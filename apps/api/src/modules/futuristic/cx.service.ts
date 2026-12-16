import crypto from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  CUSTOMER_TRANSLATIONS,
  analyzePaintCondition,
  computeEcoSavings,
  computeGlossDelta,
  parseVoiceWashCommand,
  recommendPackage,
  type VehicleCategory,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  coupons,
  crewTips,
  customers,
  householdWallets,
  serviceOrders,
  servicePackages,
  valetTrips,
  vehicles,
  washPasses,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export const cxService = {
  // Feature 21: AI Paint & Swirl Analyzer
  analyzePaint(input: {
    paintType: 'standard' | 'matte' | 'ceramic_coated' | 'wrapped' | 'vintage';
    daysSinceLastWash: number;
    parkedOutdoors: boolean;
    monsoonSeason?: boolean;
  }) {
    return analyzePaintCondition(input);
  },

  // Feature 23: Voice-First Hands-Free Check-In Parser
  parseVoice(transcript: string) {
    return parseVoiceWashCommand(transcript);
  },

  // Feature 24: Weather-Aware Rain Guarantee Voucher (creates a 48h free rinse coupon for a delivered order)
  async claimRainGuarantee(input: { statusToken: string; weatherCondition: string }) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.statusToken, input.statusToken))
      .limit(1);

    if (!order) throw Errors.notFound('Order not found');

    const code = `RAIN-${order.id.slice(0, 6).toUpperCase()}`;
    const [existing] = await db
      .select()
      .from(coupons)
      .where(and(eq(coupons.branchId, order.branchId), eq(coupons.code, code)))
      .limit(1);

    if (existing) {
      return {
        claimed: true,
        alreadyClaimed: true,
        couponCode: existing.code,
        validUntil: existing.expiresAt,
        weatherCondition: input.weatherCondition,
      };
    }

    const validUntil = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const [created] = await db
      .insert(coupons)
      .values({
        branchId: order.branchId,
        code,
        discountType: 'percent',
        discountValue: 100,
        minBillPaise: 0,
        maxUses: 1,
        usedCount: 0,
        expiresAt: validUntil,
        isActive: true,
      })
      .returning();

    return {
      claimed: true,
      alreadyClaimed: false,
      couponCode: created!.code,
      validUntil: created!.expiresAt,
      weatherCondition: input.weatherCondition,
    };
  },

  // Feature 25: One-Tap Crew Tipping
  async submitTip(input: { statusToken: string; amountPaise: number; message?: string }) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.statusToken, input.statusToken))
      .limit(1);

    if (!order) throw Errors.notFound('Order not found');

    const [tip] = await db
      .insert(crewTips)
      .values({
        branchId: order.branchId,
        orderId: order.id,
        customerId: order.customerId,
        amountPaise: input.amountPaise,
        message: input.message?.trim() || null,
      })
      .returning();

    return tip;
  },

  async listTips(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(crewTips)
      .where(eq(crewTips.branchId, branchId))
      .orderBy(desc(crewTips.createdAt))
      .limit(100);
  },

  // Feature 26: Subscription Wash Passes
  async issueWashPass(input: {
    branchId: string;
    actorUserId: string;
    customerId: string;
    planName: string;
    totalWashes: number;
    validityDays: number;
  }) {
    const db = getDb();
    const [cust] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, input.customerId), eq(customers.branchId, input.branchId)))
      .limit(1);

    if (!cust) throw Errors.notFound('Customer not found');

    const passCode = `PASS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const expiresAt = new Date(Date.now() + input.validityDays * 24 * 60 * 60 * 1000);

    const [pass] = await db
      .insert(washPasses)
      .values({
        branchId: input.branchId,
        customerId: input.customerId,
        planName: input.planName,
        totalWashes: input.totalWashes,
        remainingWashes: input.totalWashes,
        passCode,
        expiresAt,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'wash_pass.issued',
      entityType: 'wash_pass',
      entityId: pass!.id,
      afterState: { passCode, totalWashes: input.totalWashes },
    });

    return pass!;
  },

  async listWashPasses(branchId: string, customerId?: string) {
    const db = getDb();
    const conditions = [eq(washPasses.branchId, branchId)];
    if (customerId) conditions.push(eq(washPasses.customerId, customerId));
    return db
      .select()
      .from(washPasses)
      .where(and(...conditions))
      .orderBy(desc(washPasses.createdAt));
  },

  async redeemWashPass(input: { branchId: string; actorUserId: string; passId: string }) {
    const db = getDb();
    const [pass] = await db
      .select()
      .from(washPasses)
      .where(and(eq(washPasses.id, input.passId), eq(washPasses.branchId, input.branchId)))
      .limit(1);

    if (!pass) throw Errors.notFound('Wash pass not found');
    if (pass.remainingWashes <= 0) throw Errors.validation('No washes remaining on this pass');
    if (new Date(pass.expiresAt).getTime() < Date.now()) {
      throw Errors.validation('Wash pass has expired');
    }

    const [updated] = await db
      .update(washPasses)
      .set({ remainingWashes: pass.remainingWashes - 1 })
      .where(eq(washPasses.id, pass.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'wash_pass.redeemed',
      entityType: 'wash_pass',
      entityId: pass.id,
      afterState: { remainingWashes: updated!.remainingWashes },
    });

    return updated!;
  },

  // Feature 27: Valet Pickup & Drop Live Tracker with OTP
  async dispatchValet(input: {
    branchId: string;
    actorUserId: string;
    orderId: string;
    tripType: 'pickup' | 'drop';
    driverName: string;
    pickupAddress: string;
  }) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, input.orderId), eq(serviceOrders.branchId, input.branchId)))
      .limit(1);

    if (!order) throw Errors.notFound('Order not found');

    const handoverOtp = String(crypto.randomInt(1000, 9999));
    const [trip] = await db
      .insert(valetTrips)
      .values({
        branchId: input.branchId,
        orderId: input.orderId,
        tripType: input.tripType,
        driverName: input.driverName,
        pickupAddress: input.pickupAddress,
        handoverOtp,
        status: 'dispatched',
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'valet.dispatched',
      entityType: 'valet_trip',
      entityId: trip!.id,
      afterState: { orderId: input.orderId, tripType: input.tripType },
    });

    return trip!;
  },

  async verifyValetOtp(input: {
    branchId: string;
    actorUserId: string;
    tripId: string;
    otp: string;
  }) {
    const db = getDb();
    const [trip] = await db
      .select()
      .from(valetTrips)
      .where(and(eq(valetTrips.id, input.tripId), eq(valetTrips.branchId, input.branchId)))
      .limit(1);

    if (!trip) throw Errors.notFound('Valet trip not found');
    if (trip.handoverOtp !== input.otp) throw Errors.validation('Invalid handover OTP');

    const [updated] = await db
      .update(valetTrips)
      .set({ status: 'handed_over' })
      .where(eq(valetTrips.id, trip.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'valet.handed_over',
      entityType: 'valet_trip',
      entityId: trip.id,
    });

    return updated;
  },

  async getPublicValetForOrder(statusToken: string) {
    const db = getDb();
    const [order] = await db
      .select({ id: serviceOrders.id })
      .from(serviceOrders)
      .where(eq(serviceOrders.statusToken, statusToken))
      .limit(1);

    if (!order) return null;
    const [trip] = await db
      .select({
        id: valetTrips.id,
        tripType: valetTrips.tripType,
        driverName: valetTrips.driverName,
        handoverOtp: valetTrips.handoverOtp,
        status: valetTrips.status,
        createdAt: valetTrips.createdAt,
      })
      .from(valetTrips)
      .where(eq(valetTrips.orderId, order.id))
      .orderBy(desc(valetTrips.createdAt))
      .limit(1);

    return trip ?? null;
  },

  // Feature 28: Eco-Savings Calculator (uses real order counts)
  async getPublicEcoMetrics() {
    const db = getDb();
    const [row] = await db
      .select({ totalOrders: sql<number>`count(*)::int` })
      .from(serviceOrders);
    const completedOrActive = row?.totalOrders ?? 0;
    const studioLitresPerWash = 45;
    const savings = computeEcoSavings({
      studioLitresUsed: studioLitresPerWash * Math.max(1, completedOrActive),
      homeHoseBaselineLitres: 180 * Math.max(1, completedOrActive),
    });
    return {
      totalWashesTracked: completedOrActive,
      ...savings,
    };
  },

  // Feature 29: Multi-Language Customer Dictionary
  getTranslations(lang: 'en' | 'ml' | 'hi' | 'ta') {
    return CUSTOMER_TRANSLATIONS[lang] ?? CUSTOMER_TRANSLATIONS.en;
  },

  // Feature 30: Family & Household Shared Wallet
  async getWallet(branchId: string, customerId: string) {
    const db = getDb();
    const [wallet] = await db
      .select()
      .from(householdWallets)
      .where(and(eq(householdWallets.branchId, branchId), eq(householdWallets.customerId, customerId)))
      .limit(1);

    return wallet ?? { branchId, customerId, balancePaise: 0 };
  },

  async adjustWallet(input: {
    branchId: string;
    actorUserId: string;
    customerId: string;
    deltaPaise: number;
    reason: string;
  }) {
    const db = getDb();
    const [cust] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, input.customerId), eq(customers.branchId, input.branchId)))
      .limit(1);

    if (!cust) throw Errors.notFound('Customer not found');

    const [existing] = await db
      .select()
      .from(householdWallets)
      .where(eq(householdWallets.customerId, input.customerId))
      .limit(1);

    const currentBalance = existing?.balancePaise ?? 0;
    const nextBalance = currentBalance + input.deltaPaise;
    if (nextBalance < 0) {
      throw Errors.validation('Insufficient household wallet balance');
    }

    const [wallet] = existing
      ? await db
          .update(householdWallets)
          .set({ balancePaise: nextBalance, updatedAt: new Date() })
          .where(eq(householdWallets.id, existing.id))
          .returning()
      : await db
          .insert(householdWallets)
          .values({
            branchId: input.branchId,
            customerId: input.customerId,
            balancePaise: nextBalance,
          })
          .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'wallet.adjusted',
      entityType: 'household_wallet',
      entityId: wallet!.id,
      afterState: { deltaPaise: input.deltaPaise, balancePaise: nextBalance, reason: input.reason },
    });

    return wallet!;
  },

  // Feature 31: Interactive Package Recommender
  async recommendPackageForInput(input: {
    branchId: string;
    vehicleCategory: VehicleCategory;
    parkedOutdoors: boolean;
    daysSinceWash: number;
    hasPetsOrKids: boolean;
  }) {
    const db = getDb();
    const rec = recommendPackage({
      parkedOutdoors: input.parkedOutdoors,
      daysSinceWash: input.daysSinceWash,
      hasPetsOrKids: input.hasPetsOrKids,
    });
    const packages = await db
      .select()
      .from(servicePackages)
      .where(and(eq(servicePackages.branchId, input.branchId), eq(servicePackages.isActive, true)));

    return {
      recommendation: rec,
      matchingPackages: packages,
    };
  },

  // Feature 33: Milestone Celebration Check
  async getCustomerCelebration(statusToken: string) {
    const db = getDb();
    const [row] = await db
      .select({
        totalVisits: customers.totalVisits,
        fullName: customers.fullName,
        plateFormatted: vehicles.plateFormatted,
      })
      .from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customerId, customers.id))
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .where(eq(serviceOrders.statusToken, statusToken))
      .limit(1);

    if (!row) throw Errors.notFound('Order not found');

    const visits = row.totalVisits;
    const isMilestone = visits > 0 && (visits === 1 || visits % 5 === 0);
    return {
      isMilestone,
      totalVisits: visits,
      badge: visits >= 20 ? 'Platinum Regular' : visits >= 10 ? 'Gold Regular' : visits >= 5 ? '5-Wash Club' : 'Welcome Wash',
      firstName: row.fullName.split(' ')[0],
      plateFormatted: row.plateFormatted,
    };
  },

  // Feature 34: Gloss & Shine Delta Score
  computeGloss(beforeScore: number, afterScore: number) {
    return computeGlossDelta(beforeScore, afterScore);
  },

  // Feature 35: Lounge Wi-Fi & Comfort Card
  getLoungeComfortInfo() {
    return {
      wifiSsid: 'SudsFlow-Studio-5G',
      wifiGuestPass: 'SPARKLE2026',
      amenities: ['Filtered Water & Coffee', 'AC Lounge', 'Live Bay View', 'Free Phone Charging'],
    };
  },
};
