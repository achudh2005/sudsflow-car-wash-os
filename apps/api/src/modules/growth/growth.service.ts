import { and, count, desc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  campaigns,
  couponRedemptions,
  coupons,
  customers,
  loyaltyAccounts,
  loyaltyTransactions,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';

export class GrowthService {
  async getSegments(branchId: string) {
    const db = getDb();
    const all = await db.select().from(customers).where(eq(customers.branchId, branchId));
    const now = Date.now();

    const segments = {
      new: 0,
      regular: 0,
      vip: 0,
      overdue_21d: 0,
      lost_60d: 0,
    };

    for (const c of all) {
      if (c.segment === 'vip' || c.totalSpentPaise >= 500000) segments.vip++;
      else if (c.totalVisits >= 3) segments.regular++;
      else segments.new++;

      if (c.lastVisitAt) {
        const days = (now - c.lastVisitAt.getTime()) / 86400_000;
        if (days > 60) segments.lost_60d++;
        else if (days > 21) segments.overdue_21d++;
      }
    }

    return {
      totalCustomers: all.length,
      segments,
      suggestedAction:
        segments.overdue_21d > 0
          ? `${segments.overdue_21d} customers are 21+ days overdue — send a comeback offer.`
          : 'All active customers are within their wash cycle.',
    };
  }

  async listCoupons(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(coupons)
      .where(eq(coupons.branchId, branchId))
      .orderBy(desc(coupons.createdAt));
  }

  async createCoupon(
    branchId: string,
    input: {
      code: string;
      discountType: 'percentage' | 'flat' | 'free_addon';
      discountValue: number;
      minBillPaise: number;
      maxUses?: number | null;
      maxUsesPerCustomer: number;
      expiresAt: string;
    },
  ) {
    const db = getDb();
    const [existing] = await db
      .select({ id: coupons.id })
      .from(coupons)
      .where(and(eq(coupons.branchId, branchId), eq(coupons.code, input.code)))
      .limit(1);
    if (existing) throw Errors.conflict(`Coupon ${input.code} already exists`);

    const [created] = await db
      .insert(coupons)
      .values({
        branchId,
        code: input.code,
        discountType: input.discountType,
        discountValue: input.discountValue,
        minBillPaise: input.minBillPaise,
        maxUses: input.maxUses ?? null,
        maxUsesPerCustomer: input.maxUsesPerCustomer,
        expiresAt: new Date(input.expiresAt),
      })
      .returning();
    return created!;
  }

  /**
   * Transactionally validates and redeems a coupon, preventing duplicate redemption.
   */
  async redeemCoupon(
    branchId: string,
    input: { code: string; customerId: string; orderId: string; billPaise: number },
  ) {
    const db = getDb();
    const code = input.code.trim().toUpperCase();

    return db.transaction(async (tx) => {
      const [coupon] = await tx
        .select()
        .from(coupons)
        .where(and(eq(coupons.branchId, branchId), eq(coupons.code, code)))
        .limit(1);

      if (!coupon || !coupon.isActive) throw Errors.notFound('Coupon');
      if (coupon.expiresAt < new Date()) throw Errors.validation('Coupon has expired');
      if (input.billPaise < coupon.minBillPaise) {
        throw Errors.validation('Order bill does not meet minimum amount for this coupon');
      }
      if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
        throw Errors.validation('Coupon usage limit reached');
      }

      const [custUses] = await tx
        .select({ total: count() })
        .from(couponRedemptions)
        .where(
          and(
            eq(couponRedemptions.couponId, coupon.id),
            eq(couponRedemptions.customerId, input.customerId),
          ),
        );
      if (Number(custUses?.total ?? 0) >= coupon.maxUsesPerCustomer) {
        throw Errors.conflict('Customer has already redeemed this coupon');
      }

      await tx.insert(couponRedemptions).values({
        couponId: coupon.id,
        customerId: input.customerId,
        orderId: input.orderId,
      });

      await tx
        .update(coupons)
        .set({ usedCount: coupon.usedCount + 1 })
        .where(eq(coupons.id, coupon.id));

      const discountPaise =
        coupon.discountType === 'percentage'
          ? Math.round((input.billPaise * coupon.discountValue) / 100)
          : coupon.discountType === 'flat'
            ? Math.min(coupon.discountValue, input.billPaise)
            : 0;

      return { coupon, discountPaise };
    });
  }

  async awardLoyaltyWash(branchId: string, customerId: string, orderId: string) {
    const db = getDb();
    let [acct] = await db
      .select()
      .from(loyaltyAccounts)
      .where(eq(loyaltyAccounts.customerId, customerId))
      .limit(1);

    if (!acct) {
      const [created] = await db
        .insert(loyaltyAccounts)
        .values({ branchId, customerId })
        .returning();
      acct = created!;
    }

    const nextWashes = acct.lifetimeWashes + 1;
    const earnedFreeWash = nextWashes % 6 === 0 ? 1 : 0;
    const nextTier =
      nextWashes >= 20 ? 'vip' : nextWashes >= 12 ? 'platinum' : nextWashes >= 6 ? 'gold' : 'silver';

    const [updated] = await db
      .update(loyaltyAccounts)
      .set({
        lifetimeWashes: nextWashes,
        pointsBalance: acct.pointsBalance + 50,
        washCredits: acct.washCredits + earnedFreeWash,
        tier: nextTier,
        updatedAt: new Date(),
      })
      .where(eq(loyaltyAccounts.id, acct.id))
      .returning();

    await db.insert(loyaltyTransactions).values({
      accountId: acct.id,
      orderId,
      type: 'earn',
      pointsDelta: 50,
      creditsDelta: earnedFreeWash,
      description: earnedFreeWash
        ? 'Completed 6th wash — earned 1 free basic wash credit!'
        : 'Wash completed (+50 loyalty points)',
    });

    return updated!;
  }

  async listLoyalty(branchId: string) {
    const db = getDb();
    return db
      .select({
        account: loyaltyAccounts,
        customerName: customers.fullName,
        customerPhone: customers.phone,
      })
      .from(loyaltyAccounts)
      .innerJoin(customers, eq(loyaltyAccounts.customerId, customers.id))
      .where(eq(loyaltyAccounts.branchId, branchId))
      .orderBy(desc(loyaltyAccounts.lifetimeWashes))
      .limit(100);
  }

  async listCampaigns(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(campaigns)
      .where(eq(campaigns.branchId, branchId))
      .orderBy(desc(campaigns.createdAt));
  }
}

export const growthService = new GrowthService();
