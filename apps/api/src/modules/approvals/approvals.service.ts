import { and, desc, eq, lt, ne, sql } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  approvalRequests,
  cashDrawerSessions,
  integrityAlerts,
  notifications,
  serviceOrders,
  users,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { AppError } from '../../utils/errors.js';

export interface ApprovalThresholds {
  discountPercentThreshold: number;
  discountAmountThresholdPaise: number;
  refundThresholdPaise: number;
  voidAfterStartRequiresApproval: boolean;
}

export const DEFAULT_APPROVAL_THRESHOLDS: ApprovalThresholds = {
  discountPercentThreshold: 15,
  discountAmountThresholdPaise: 50000, // ₹500
  refundThresholdPaise: 10000, // ₹100
  voidAfterStartRequiresApproval: true,
};

export const approvalsService = {
  async expirePendingRequests(branchId: string) {
    const db = getDb();
    await db
      .update(approvalRequests)
      .set({ status: 'expired' })
      .where(
        and(
          eq(approvalRequests.branchId, branchId),
          eq(approvalRequests.status, 'pending'),
          lt(approvalRequests.expiresAt, new Date()),
        ),
      );
  },

  async createRequest(input: {
    branchId: string;
    requestedBy: string;
    requestType: 'discount' | 'price_override' | 'void_order' | 'refund';
    entityType: 'order' | 'invoice';
    entityId: string;
    amountPaise: number;
    discountPercent?: number;
    reason: string;
    expiresInHours?: number;
  }) {
    const db = getDb();
    const expiresAt = new Date(Date.now() + (input.expiresInHours ?? 24) * 3600 * 1000);
    const [created] = await db
      .insert(approvalRequests)
      .values({
        branchId: input.branchId,
        requestedBy: input.requestedBy,
        requestType: input.requestType,
        entityType: input.entityType,
        entityId: input.entityId,
        amountPaise: input.amountPaise,
        discountPercent: input.discountPercent ?? 0,
        reason: input.reason,
        status: 'pending',
        expiresAt,
      })
      .returning();

    // Notify owners/managers in this branch
    const approvers = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.branchId, input.branchId),
          eq(users.isActive, true),
          ne(users.id, input.requestedBy),
        ),
      );

    for (const approver of approvers.slice(0, 5)) {
      await db.insert(notifications).values({
        branchId: input.branchId,
        userId: approver.id,
        type: 'approval_request',
        title: `Approval needed: ${input.requestType.replace('_', ' ')}`,
        body: input.reason,
        metadata: { approvalRequestId: created!.id, entityId: input.entityId },
      });
    }

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.requestedBy,
      action: 'approval.requested',
      entityType: input.entityType,
      entityId: input.entityId,
      afterState: created,
    });

    return created!;
  },

  async listRequests(input: { branchId: string; userId: string; canApprove: boolean }) {
    const db = getDb();
    await this.expirePendingRequests(input.branchId);

    const whereClause = input.canApprove
      ? eq(approvalRequests.branchId, input.branchId)
      : and(
          eq(approvalRequests.branchId, input.branchId),
          eq(approvalRequests.requestedBy, input.userId),
        );

    return db
      .select()
      .from(approvalRequests)
      .where(whereClause)
      .orderBy(desc(approvalRequests.createdAt))
      .limit(100);
  },

  async decideRequest(input: {
    id: string;
    branchId: string;
    actorUserId: string;
    decision: 'approved' | 'rejected';
    note?: string;
  }) {
    const db = getDb();
    await this.expirePendingRequests(input.branchId);

    const [existing] = await db
      .select()
      .from(approvalRequests)
      .where(and(eq(approvalRequests.id, input.id), eq(approvalRequests.branchId, input.branchId)))
      .limit(1);

    if (!existing) {
      throw new AppError(404, 'APPROVAL_NOT_FOUND', 'Approval request not found.');
    }
    if (existing.status !== 'pending') {
      throw new AppError(
        409,
        'APPROVAL_NOT_PENDING',
        `Approval request is already ${existing.status}.`,
      );
    }

    const [updated] = await db
      .update(approvalRequests)
      .set({
        status: input.decision,
        decidedBy: input.actorUserId,
        decisionNote: input.note ?? null,
        decidedAt: new Date(),
      })
      .where(eq(approvalRequests.id, existing.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: `approval.${input.decision}`,
      entityType: existing.entityType,
      entityId: existing.entityId,
      beforeState: { status: existing.status },
      afterState: { status: input.decision, note: input.note },
    });

    return updated!;
  },

  async runIntegrityScan(branchId: string, actorUserId: string) {
    const db = getDb();
    const createdAlerts = [];

    // 1. Check closed cash drawer sessions with variance > ₹50 (5000 paise)
    const varianceSessions = await db
      .select()
      .from(cashDrawerSessions)
      .where(
        and(
          eq(cashDrawerSessions.branchId, branchId),
          eq(cashDrawerSessions.status, 'closed'),
          sql`ABS(COALESCE(${cashDrawerSessions.variancePaise}, 0)) > 5000`,
        ),
      )
      .orderBy(desc(cashDrawerSessions.closedAt))
      .limit(10);

    if (varianceSessions.length > 0) {
      const latest = varianceSessions[0]!;
      const [alert] = await db
        .insert(integrityAlerts)
        .values({
          branchId,
          alertType: 'cash_variance',
          severity: Math.abs(latest.variancePaise ?? 0) > 20000 ? 'high' : 'medium',
          subjectUserId: latest.closedByUserId,
          summary: `${varianceSessions.length} cash drawer session(s) recorded a variance exceeding ₹50.`,
          evidence: {
            sessionIds: varianceSessions.map((s) => s.id),
            latestVariancePaise: latest.variancePaise,
          },
          status: 'open',
        })
        .returning();
      createdAlerts.push(alert!);
    }

    // 2. Check frequent cancelled/voided orders (>= 3 in branch)
    const cancelledOrders = await db
      .select({ id: serviceOrders.id, orderNumber: serviceOrders.orderNumber })
      .from(serviceOrders)
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          eq(serviceOrders.status, 'cancelled'),
        ),
      )
      .limit(20);

    if (cancelledOrders.length >= 3) {
      const [alert] = await db
        .insert(integrityAlerts)
        .values({
          branchId,
          alertType: 'frequent_voids',
          severity: 'medium',
          summary: `${cancelledOrders.length} cancelled or voided orders detected for review.`,
          evidence: {
            orderIds: cancelledOrders.map((o) => o.id),
            orderNumbers: cancelledOrders.map((o) => o.orderNumber),
          },
          status: 'open',
        })
        .returning();
      createdAlerts.push(alert!);
    }

    // 3. Check high discount requests (> 25%)
    const highDiscounts = await db
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.branchId, branchId),
          sql`${approvalRequests.discountPercent} >= 25`,
        ),
      )
      .limit(20);

    if (highDiscounts.length > 0) {
      const [alert] = await db
        .insert(integrityAlerts)
        .values({
          branchId,
          alertType: 'high_discount_rate',
          severity: 'low',
          subjectUserId: highDiscounts[0]!.requestedBy,
          summary: `${highDiscounts.length} discount request(s) of 25% or more recorded.`,
          evidence: {
            approvalIds: highDiscounts.map((d) => d.id),
          },
          status: 'open',
        })
        .returning();
      createdAlerts.push(alert!);
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'integrity.scan_executed',
      entityType: 'branch',
      entityId: branchId,
      afterState: { alertsGenerated: createdAlerts.length },
    });

    return createdAlerts;
  },

  async listIntegrityAlerts(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(integrityAlerts)
      .where(eq(integrityAlerts.branchId, branchId))
      .orderBy(desc(integrityAlerts.createdAt))
      .limit(100);
  },

  async reviewIntegrityAlert(input: {
    id: string;
    branchId: string;
    actorUserId: string;
    note: string;
  }) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(integrityAlerts)
      .where(and(eq(integrityAlerts.id, input.id), eq(integrityAlerts.branchId, input.branchId)))
      .limit(1);

    if (!existing) {
      throw new AppError(404, 'ALERT_NOT_FOUND', 'Integrity alert not found.');
    }

    const [updated] = await db
      .update(integrityAlerts)
      .set({
        status: 'reviewed',
        reviewedBy: input.actorUserId,
        reviewNote: input.note,
        reviewedAt: new Date(),
      })
      .where(eq(integrityAlerts.id, existing.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'integrity.alert_reviewed',
      entityType: 'integrity_alert',
      entityId: existing.id,
      afterState: { status: 'reviewed', note: input.note },
    });

    return updated!;
  },
};
