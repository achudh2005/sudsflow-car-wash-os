import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  coupons,
  customerConsents,
  customers,
  flashOfferCampaigns,
  flashOfferDispatches,
  serviceOrders,
} from '../../db/schema/index.js';
import { equipmentService } from '../inventory/equipment.service.js';
import { auditService } from '../audit/audit.service.js';
import { AppError } from '../../utils/errors.js';

export const flashAutopilotService = {
  async getLiveUtilisation(branchId: string) {
    const db = getDb();
    const cap = await equipmentService.getEffectiveBayCapacity(branchId);
    const activeOrders = await db
      .select({ id: serviceOrders.id })
      .from(serviceOrders)
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          inArray(serviceOrders.status, [
            'received',
            'waiting',
            'washing_started',
            'exterior_cleaning',
            'interior_cleaning',
          ]),
        ),
      );

    const available = Math.max(1, cap.availableBays);
    const utilisationPct = Math.min(100, Math.round((activeOrders.length / available) * 100));
    return {
      activeOrders: activeOrders.length,
      availableBays: cap.availableBays,
      utilisationPct,
    };
  },

  async getDashboard(branchId: string) {
    const db = getDb();
    const util = await this.getLiveUtilisation(branchId);
    const campaigns = await db
      .select()
      .from(flashOfferCampaigns)
      .where(eq(flashOfferCampaigns.branchId, branchId))
      .orderBy(desc(flashOfferCampaigns.createdAt))
      .limit(20);

    const totalRevenuePaise = campaigns.reduce((s, c) => s + c.incrementalRevenuePaise, 0);
    const totalDiscountCostPaise = campaigns.reduce((s, c) => s + c.discountCostPaise, 0);

    return {
      utilisation: util,
      campaigns,
      totals: {
        messagesSent: campaigns.reduce((s, c) => s + c.messagesSent, 0),
        redemptions: campaigns.reduce((s, c) => s + c.redemptions, 0),
        incrementalRevenuePaise: totalRevenuePaise,
        discountCostPaise: totalDiscountCostPaise,
      },
    };
  },

  async proposeOrTrigger(input: {
    branchId: string;
    actorUserId: string;
    autopilot: boolean;
    utilisationThresholdPct?: number;
    discountPercent?: number;
    maxMessages?: number;
    dailyBudgetPaise?: number;
    minGapDays?: number;
    currentHourIst?: number;
  }) {
    const db = getDb();
    // Quiet hours guardrail (08:00–20:00 IST allowed)
    const hour = input.currentHourIst ?? 14;
    if (hour < 8 || hour >= 20) {
      throw new AppError(
        400,
        'QUIET_HOURS',
        'Flash marketing offers cannot be sent during quiet hours (20:00–08:00 IST).',
      );
    }

    const threshold = input.utilisationThresholdPct ?? 60;
    const util = await this.getLiveUtilisation(input.branchId);

    // Stop active campaigns if utilisation rises above threshold
    if (util.utilisationPct >= threshold) {
      await db
        .update(flashOfferCampaigns)
        .set({ status: 'stopped' })
        .where(
          and(
            eq(flashOfferCampaigns.branchId, input.branchId),
            inArray(flashOfferCampaigns.status, ['proposed', 'approved', 'sent']),
          ),
        );
      return {
        quietWindowDetected: false,
        utilisationPct: util.utilisationPct,
        stoppedActive: true,
        campaign: null,
      };
    }

    const [campaign] = await db
      .insert(flashOfferCampaigns)
      .values({
        branchId: input.branchId,
        status: input.autopilot ? 'approved' : 'proposed',
        utilisationPct: util.utilisationPct,
        discountPercent: Math.min(40, Math.max(5, input.discountPercent ?? 15)),
        maxMessages: Math.min(500, Math.max(1, input.maxMessages ?? 10)),
        dailyBudgetPaise: input.dailyBudgetPaise ?? 200000,
        minGapDays: input.minGapDays ?? 14,
        windowLabel: 'Next 2 hours',
      })
      .returning();

    if (input.autopilot) {
      const dispatched = await this.approveAndDispatch({
        branchId: input.branchId,
        campaignId: campaign!.id,
        actorUserId: input.actorUserId,
        currentHourIst: hour,
      });
      return {
        quietWindowDetected: true,
        utilisationPct: util.utilisationPct,
        stoppedActive: false,
        campaign: dispatched.campaign,
        dispatchedCount: dispatched.dispatchedCount,
      };
    }

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'flash_offer.proposed',
      entityType: 'flash_offer_campaign',
      entityId: campaign!.id,
      afterState: { utilisationPct: util.utilisationPct },
    });

    return {
      quietWindowDetected: true,
      utilisationPct: util.utilisationPct,
      stoppedActive: false,
      campaign: campaign!,
      dispatchedCount: 0,
    };
  },

  async approveAndDispatch(input: {
    branchId: string;
    campaignId: string;
    actorUserId: string;
    currentHourIst?: number;
  }) {
    const db = getDb();
    const hour = input.currentHourIst ?? 14;
    if (hour < 8 || hour >= 20) {
      throw new AppError(400, 'QUIET_HOURS', 'Cannot send marketing offers during quiet hours.');
    }

    const util = await this.getLiveUtilisation(input.branchId);
    const [campaign] = await db
      .select()
      .from(flashOfferCampaigns)
      .where(
        and(
          eq(flashOfferCampaigns.id, input.campaignId),
          eq(flashOfferCampaigns.branchId, input.branchId),
        ),
      )
      .limit(1);

    if (!campaign) throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Flash campaign not found.');
    if (campaign.status === 'stopped' || campaign.status === 'sent') {
      throw new AppError(409, 'CAMPAIGN_CLOSED', `Campaign is already ${campaign.status}.`);
    }

    // Opted-in customers only
    const rows = await db
      .select({ customer: customers, consent: customerConsents })
      .from(customers)
      .leftJoin(customerConsents, eq(customerConsents.customerId, customers.id))
      .where(eq(customers.branchId, input.branchId));

    const gapCutoff = new Date(Date.now() - campaign.minGapDays * 24 * 3600 * 1000);
    const recentDispatches = await db
      .select({ customerId: flashOfferDispatches.customerId })
      .from(flashOfferDispatches)
      .where(
        and(
          eq(flashOfferDispatches.branchId, input.branchId),
          gte(flashOfferDispatches.sentAt, gapCutoff),
        ),
      );
    const blockedCustomerIds = new Set(recentDispatches.map((d) => d.customerId));

    const eligible = rows
      .filter((r) => {
        if (blockedCustomerIds.has(r.customer.id)) return false;
        if (r.consent && (!r.consent.marketingWhatsapp || r.consent.marketingOptOutAt)) {
          return false;
        }
        return true;
      })
      .slice(0, campaign.maxMessages);

    let sentCount = 0;
    let estDiscountCost = 0;
    const estDiscountPerOrderPaise = Math.round(50000 * (campaign.discountPercent / 100));

    for (const r of eligible) {
      if (estDiscountCost + estDiscountPerOrderPaise > campaign.dailyBudgetPaise) break;
      const code = `FLASH${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      await db.insert(coupons).values({
        branchId: input.branchId,
        code,
        discountType: 'percent',
        discountValue: campaign.discountPercent,
        maxUses: 1,
        expiresAt: new Date(Date.now() + 2 * 3600 * 1000),
        isActive: true,
      });

      await db.insert(flashOfferDispatches).values({
        branchId: input.branchId,
        campaignId: campaign.id,
        customerId: r.customer.id,
        couponCode: code,
      });

      sentCount += 1;
      estDiscountCost += estDiscountPerOrderPaise;
    }

    const [updated] = await db
      .update(flashOfferCampaigns)
      .set({
        status: 'sent',
        utilisationPct: util.utilisationPct,
        messagesSent: sentCount,
        discountCostPaise: estDiscountCost,
      })
      .where(eq(flashOfferCampaigns.id, campaign.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'flash_offer.dispatched',
      entityType: 'flash_offer_campaign',
      entityId: campaign.id,
      afterState: { sentCount, estDiscountCost },
    });

    return { campaign: updated!, dispatchedCount: sentCount };
  },
};
