import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  customers,
  serviceAddons,
  upsellEvents,
  upsellRules,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';

export class UpsellService {
  async listRules(branchId: string) {
    const db = getDb();
    return db
      .select({
        rule: upsellRules,
        addonName: serviceAddons.name,
        addonPricePaise: serviceAddons.pricePaise,
      })
      .from(upsellRules)
      .innerJoin(serviceAddons, eq(upsellRules.addonId, serviceAddons.id))
      .where(eq(upsellRules.branchId, branchId))
      .orderBy(desc(upsellRules.createdAt));
  }

  async createRule(
    branchId: string,
    input: {
      name: string;
      addonId: string;
      message: string;
      minDaysSinceWash?: number;
      vehicleCategory?: string;
      promoPricePaise?: number;
      cooldownDays?: number;
    },
  ) {
    const db = getDb();
    const [created] = await db
      .insert(upsellRules)
      .values({
        branchId,
        name: input.name,
        addonId: input.addonId,
        message: input.message,
        minDaysSinceWash: input.minDaysSinceWash ?? 0,
        vehicleCategory: input.vehicleCategory ?? null,
        promoPricePaise: input.promoPricePaise ?? null,
        cooldownDays: input.cooldownDays ?? 30,
      })
      .returning();
    return created!;
  }

  async getSuggestions(
    branchId: string,
    params: { customerId?: string; vehicleCategory?: string },
  ) {
    const db = getDb();
    let daysSinceLastVisit = 999;
    if (params.customerId) {
      const [cust] = await db
        .select({ lastVisitAt: customers.lastVisitAt })
        .from(customers)
        .where(and(eq(customers.id, params.customerId), eq(customers.branchId, branchId)))
        .limit(1);
      if (cust?.lastVisitAt) {
        daysSinceLastVisit = Math.floor(
          (Date.now() - cust.lastVisitAt.getTime()) / 86400_000,
        );
      }
    }

    const rules = await db
      .select({
        rule: upsellRules,
        addonName: serviceAddons.name,
        addonPricePaise: serviceAddons.pricePaise,
        estimatedMinutes: serviceAddons.estimatedMinutes,
      })
      .from(upsellRules)
      .innerJoin(serviceAddons, eq(upsellRules.addonId, serviceAddons.id))
      .where(and(eq(upsellRules.branchId, branchId), eq(upsellRules.isActive, true)));

    const matched: Array<{
      ruleId: string;
      addonId: string;
      addonName: string;
      message: string;
      pricePaise: number;
      estimatedMinutes: number;
    }> = [];

    for (const r of rules) {
      if (r.rule.minDaysSinceWash > daysSinceLastVisit) continue;
      if (
        r.rule.vehicleCategory &&
        params.vehicleCategory &&
        r.rule.vehicleCategory !== params.vehicleCategory
      ) {
        continue;
      }

      if (params.customerId) {
        const cutoff = new Date(Date.now() - r.rule.cooldownDays * 86400_000);
        const recentDecline = await db
          .select({ id: upsellEvents.id })
          .from(upsellEvents)
          .where(
            and(
              eq(upsellEvents.ruleId, r.rule.id),
              eq(upsellEvents.customerId, params.customerId),
              eq(upsellEvents.outcome, 'declined'),
              gte(upsellEvents.createdAt, cutoff),
            ),
          )
          .limit(1);
        if (recentDecline.length > 0) continue;
      }

      matched.push({
        ruleId: r.rule.id,
        addonId: r.rule.addonId,
        addonName: r.addonName,
        message: r.rule.message,
        pricePaise: r.rule.promoPricePaise ?? r.addonPricePaise,
        estimatedMinutes: r.estimatedMinutes,
      });

      if (matched.length >= 2) break;
    }

    return matched;
  }

  async recordOutcome(
    branchId: string,
    input: { ruleId: string; customerId: string; outcome: 'shown' | 'accepted' | 'declined'; revenuePaise?: number },
  ) {
    const db = getDb();
    const [rule] = await db
      .select()
      .from(upsellRules)
      .where(and(eq(upsellRules.id, input.ruleId), eq(upsellRules.branchId, branchId)))
      .limit(1);
    if (!rule) throw Errors.notFound('Upsell rule');

    await db.insert(upsellEvents).values({
      branchId,
      ruleId: rule.id,
      customerId: input.customerId,
      outcome: input.outcome,
    });

    if (input.outcome === 'shown') {
      await db
        .update(upsellRules)
        .set({ shownCount: sql`${upsellRules.shownCount} + 1` })
        .where(eq(upsellRules.id, rule.id));
    } else if (input.outcome === 'accepted') {
      await db
        .update(upsellRules)
        .set({
          acceptedCount: sql`${upsellRules.acceptedCount} + 1`,
          revenueAddedPaise: sql`${upsellRules.revenueAddedPaise} + ${input.revenuePaise ?? 0}`,
        })
        .where(eq(upsellRules.id, rule.id));
    } else {
      await db
        .update(upsellRules)
        .set({ declinedCount: sql`${upsellRules.declinedCount} + 1` })
        .where(eq(upsellRules.id, rule.id));
    }

    return { recorded: true };
  }
}

export const upsellService = new UpsellService();
