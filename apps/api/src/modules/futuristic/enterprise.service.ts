import crypto from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  computeChurnRisk,
  computeDynamicPriceMultiplier,
  computeEcoSavings,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  branches,
  coatingWarranties,
  customers,
  fleetAccounts,
  invoices,
  partnerVouchers,
  referrals,
  serviceOrders,
  vehicles,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export const enterpriseService = {
  // Feature 51: EV High-Voltage Safety Protocol
  getEvSafetyProtocol() {
    return {
      title: 'EV High-Voltage Wash Safety Protocol',
      steps: [
        'Confirm charge port flap is locked & sealed before foam rinse.',
        'Keep pressure lance > 45cm away from orange HV underbody conduits.',
        'Use dielectric-safe microfiber around frunk & battery vents.',
      ],
    };
  },

  // Feature 52: Corporate & Taxi Fleet Portal
  async createFleetAccount(input: {
    branchId: string;
    actorUserId: string;
    companyName: string;
    gstin?: string;
    contactPhone: string;
    monthlyCreditLimitPaise: number;
  }) {
    const db = getDb();
    const [fleet] = await db
      .insert(fleetAccounts)
      .values({
        branchId: input.branchId,
        companyName: input.companyName,
        gstin: input.gstin ?? null,
        contactPhone: input.contactPhone,
        monthlyCreditLimitPaise: input.monthlyCreditLimitPaise,
        isActive: true,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'fleet.created',
      entityType: 'fleet_account',
      entityId: fleet!.id,
      afterState: { companyName: input.companyName },
    });

    return fleet!;
  },

  async listFleetAccounts(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(fleetAccounts)
      .where(eq(fleetAccounts.branchId, branchId))
      .orderBy(desc(fleetAccounts.createdAt));
  },

  // Feature 54: Ceramic Coating Warranty Tracker
  async issueCoatingWarranty(input: {
    branchId: string;
    actorUserId: string;
    vehicleId: string;
    packageName: string;
    years: number;
  }) {
    const db = getDb();
    const [veh] = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, input.vehicleId), eq(vehicles.branchId, input.branchId)))
      .limit(1);

    if (!veh) throw Errors.notFound('Vehicle');

    const now = new Date();
    const nextInspection = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const expires = new Date(now.getTime() + input.years * 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const certificateCode = `CER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const [warranty] = await db
      .insert(coatingWarranties)
      .values({
        branchId: input.branchId,
        vehicleId: input.vehicleId,
        packageName: input.packageName,
        years: input.years,
        certificateCode,
        nextInspectionDate: nextInspection,
        expiresAt: expires,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'warranty.issued',
      entityType: 'coating_warranty',
      entityId: warranty!.id,
      afterState: { certificateCode, years: input.years },
    });

    return warranty!;
  },

  async listWarranties(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(coatingWarranties)
      .where(eq(coatingWarranties.branchId, branchId))
      .orderBy(desc(coatingWarranties.createdAt));
  },

  // Feature 55: Dynamic Peak / Off-Peak Pricing
  getDynamicPricing(utilisationPct: number) {
    return computeDynamicPriceMultiplier(utilisationPct);
  },

  // Feature 56: Viral Referral Tree Summary
  async getReferralTree(branchId: string) {
    const db = getDb();
    const rows = await db
      .select()
      .from(referrals)
      .where(eq(referrals.branchId, branchId))
      .orderBy(desc(referrals.createdAt))
      .limit(100);
    return { totalReferrals: rows.length, referrals: rows };
  },

  // Feature 57: AI Review Reply Assistant
  draftReviewReply(input: { customerName: string; rating: number; comment?: string }) {
    if (input.rating >= 4) {
      return {
        tone: 'warm_appreciation',
        draft: `Thank you ${input.customerName} for the ${input.rating}-star rating! We loved caring for your vehicle at SudsFlow Studio and look forward to your next shine.`,
      };
    }
    return {
      tone: 'empathetic_recovery',
      draft: `Hi ${input.customerName}, thank you for your honest feedback. Our Studio Manager would love to make this right—please call us or drop by for a complimentary touch-up.`,
    };
  },

  // Feature 59: AI Customer Churn Radar
  async getChurnRadar(branchId: string) {
    const db = getDb();
    const custs = await db
      .select()
      .from(customers)
      .where(eq(customers.branchId, branchId))
      .limit(100);

    const now = Date.now();
    const flagged = custs
      .map((c) => {
        const lastMs = c.lastVisitAt ? new Date(c.lastVisitAt).getTime() : new Date(c.createdAt).getTime();
        const daysSinceLastVisit = Math.max(0, Math.floor((now - lastMs) / (24 * 60 * 60 * 1000)));
        const risk = computeChurnRisk({
          daysSinceLastVisit,
          totalVisits: c.totalVisits,
        });
        return {
          customerId: c.id,
          fullName: c.fullName,
          phone: c.phone,
          daysSinceLastVisit,
          ...risk,
        };
      })
      .sort((a, b) => b.churnScore - a.churnScore);

    return { customers: flagged };
  },

  // Feature 60: Multi-Branch Benchmark Leaderboard
  async getBranchBenchmarks() {
    const db = getDb();
    const allBranches = await db.select().from(branches);
    const counts = await db
      .select({
        branchId: serviceOrders.branchId,
        orderCount: sql<number>`count(*)::int`,
        revenuePaise: sql<number>`coalesce(sum(${serviceOrders.totalPaise}), 0)::int`,
      })
      .from(serviceOrders)
      .groupBy(serviceOrders.branchId);

    const countMap = new Map(counts.map((c) => [c.branchId, c]));
    return {
      leaderboard: allBranches
        .map((b) => {
          const stats = countMap.get(b.id);
          return {
            branchId: b.id,
            branchName: b.name,
            orderCount: stats?.orderCount ?? 0,
            revenuePaise: stats?.revenuePaise ?? 0,
          };
        })
        .sort((a, b) => b.revenuePaise - a.revenuePaise),
    };
  },

  // Feature 61: EOD Owner Digest
  async getEodDigest(branchId: string) {
    const db = getDb();
    const [orderStats] = await db
      .select({
        totalOrders: sql<number>`count(*)::int`,
        totalRevenuePaise: sql<number>`coalesce(sum(${serviceOrders.totalPaise}), 0)::int`,
      })
      .from(serviceOrders)
      .where(eq(serviceOrders.branchId, branchId));

    return {
      generatedAt: new Date().toISOString(),
      totalOrders: orderStats?.totalOrders ?? 0,
      totalRevenuePaise: orderStats?.totalRevenuePaise ?? 0,
      summary: `${orderStats?.totalOrders ?? 0} total orders tracked.`,
    };
  },

  // Feature 62: GSTR-1 & Tally Export
  async exportGstr1(branchId: string) {
    const db = getDb();
    const invs = await db
      .select()
      .from(invoices)
      .where(eq(invoices.branchId, branchId))
      .orderBy(desc(invoices.createdAt))
      .limit(200);

    const entries = invs.map((inv) => ({
      invoiceNumber: inv.invoiceNumber,
      date: new Date(inv.createdAt).toISOString().slice(0, 10),
      taxablePaise: inv.subtotalPaise,
      gstPaise: inv.cgstPaise + inv.sgstPaise,
      totalPaise: inv.totalPaise,
      gstRatePct: 18,
    }));

    return { format: 'GSTR1_TALLY_JSON', count: entries.length, entries };
  },

  // Feature 64: Partner Cross-Promo Vouchers
  async createPartnerVoucher(input: {
    branchId: string;
    actorUserId: string;
    partnerName: string;
    offerTitle: string;
  }) {
    const db = getDb();
    const voucherCode = `PRT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const [voucher] = await db
      .insert(partnerVouchers)
      .values({
        branchId: input.branchId,
        partnerName: input.partnerName,
        offerTitle: input.offerTitle,
        voucherCode,
        isRedeemed: false,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'partner_voucher.created',
      entityType: 'partner_voucher',
      entityId: voucher!.id,
      afterState: { partnerName: input.partnerName, voucherCode },
    });

    return voucher!;
  },

  async listPartnerVouchers(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(partnerVouchers)
      .where(eq(partnerVouchers.branchId, branchId))
      .orderBy(desc(partnerVouchers.createdAt));
  },

  // Feature 67: Owner Voice KPI Query
  async queryVoiceKpi(branchId: string, question: string) {
    const digest = await this.getEodDigest(branchId);
    return {
      question,
      answer: `Studio currently has ${digest.totalOrders} tracked orders totaling ₹${Math.round(digest.totalRevenuePaise / 100)}.`,
      digest,
    };
  },

  // Feature 68: Backup Health Heartbeat
  async getBackupHeartbeat() {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return {
      status: 'healthy',
      databaseReachable: true,
      checkedAt: new Date().toISOString(),
    };
  },

  // Feature 70: Public Eco Transparency Board
  async getPublicStudioMetrics() {
    const db = getDb();
    const [row] = await db
      .select({ totalOrders: sql<number>`count(*)::int` })
      .from(serviceOrders);
    const totalWashes = row?.totalOrders ?? 0;
    const eco = computeEcoSavings({
      studioLitresUsed: 45 * Math.max(1, totalWashes),
      homeHoseBaselineLitres: 180 * Math.max(1, totalWashes),
    });
    return { totalWashes, ...eco };
  },
};
