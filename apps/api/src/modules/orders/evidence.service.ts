import crypto from 'node:crypto';
import { and, asc, eq, lt } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  evidenceDisputes,
  evidenceRecords,
  serviceOrders,
  vehicles,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { AppError } from '../../utils/errors.js';

export function computeEvidenceSha256(payload: string): string {
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function maskPlate(plate: string): string {
  const parts = plate.trim().split(/\s+/);
  if (parts.length <= 2) return `${plate.slice(0, 2)} ** ${plate.slice(-2)}`;
  return `${parts[0]} ${parts[1]} ** ${parts[parts.length - 1]}`;
}

export const evidenceService = {
  async captureEvidence(input: {
    branchId: string;
    orderId: string;
    actorUserId: string;
    stage: 'checkin' | 'delivery';
    angle: string;
    mediaUrl: string;
    notes?: string;
  }) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, input.orderId), eq(serviceOrders.branchId, input.branchId)))
      .limit(1);
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Service Order not found.');

    const sha256Hash = computeEvidenceSha256(input.mediaUrl);
    const [created] = await db
      .insert(evidenceRecords)
      .values({
        branchId: input.branchId,
        orderId: order.id,
        vehicleId: order.vehicleId,
        stage: input.stage,
        angle: input.angle,
        mediaUrl: input.mediaUrl,
        sha256Hash,
        capturedByUserId: input.actorUserId,
        notes: input.notes ?? null,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'evidence.captured',
      entityType: 'evidence_record',
      entityId: created!.id,
      afterState: { orderId: order.id, stage: input.stage, angle: input.angle, sha256Hash },
    });

    return created!;
  },

  async getOrderVault(branchId: string, orderId: string) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Service Order not found.');

    const records = await db
      .select()
      .from(evidenceRecords)
      .where(eq(evidenceRecords.orderId, order.id))
      .orderBy(asc(evidenceRecords.capturedAt));

    const disputes = await db
      .select()
      .from(evidenceDisputes)
      .where(eq(evidenceDisputes.orderId, order.id))
      .orderBy(asc(evidenceDisputes.createdAt));

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      disclaimer:
        'Evidence record for record-keeping aid; not a guarantee of legal admissibility.',
      records: records.map((r) => ({
        ...r,
        hashValid: computeEvidenceSha256(r.mediaUrl) === r.sha256Hash,
      })),
      disputes,
    };
  },

  async verifyPublicOrderEvidence(orderId: string) {
    const db = getDb();
    const [row] = await db
      .select({
        order: serviceOrders,
        plateFormatted: vehicles.plateFormatted,
      })
      .from(serviceOrders)
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .where(eq(serviceOrders.id, orderId))
      .limit(1);
    if (!row) throw new AppError(404, 'ORDER_NOT_FOUND', 'Service Order not found.');

    const records = await db
      .select()
      .from(evidenceRecords)
      .where(eq(evidenceRecords.orderId, orderId))
      .orderBy(asc(evidenceRecords.capturedAt));

    const verifiedRecords = records.map((r) => {
      const actualHash = computeEvidenceSha256(r.mediaUrl);
      return {
        id: r.id,
        stage: r.stage,
        angle: r.angle,
        sha256Hash: r.sha256Hash,
        actualHash,
        valid: actualHash === r.sha256Hash,
        capturedAt: r.capturedAt,
      };
    });

    return {
      orderId,
      orderNumber: row.order.orderNumber,
      maskedPlate: maskPlate(row.plateFormatted),
      allValid: verifiedRecords.every((r) => r.valid),
      disclaimer:
        'Evidence record for record-keeping aid; not a guarantee of legal admissibility.',
      records: verifiedRecords,
    };
  },

  async addDisputeNote(input: {
    branchId: string;
    orderId: string;
    actorUserId: string;
    caseNotes: string;
  }) {
    const db = getDb();
    const [created] = await db
      .insert(evidenceDisputes)
      .values({
        branchId: input.branchId,
        orderId: input.orderId,
        caseNotes: input.caseNotes,
        createdByUserId: input.actorUserId,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'evidence.dispute_noted',
      entityType: 'service_order',
      entityId: input.orderId,
      afterState: { disputeId: created!.id },
    });

    return created!;
  },

  async purgeExpired(branchId: string, actorUserId: string, retentionDays = 90) {
    const db = getDb();
    const cutoff = new Date(Date.now() - retentionDays * 24 * 3600 * 1000);
    const deleted = await db
      .delete(evidenceRecords)
      .where(
        and(eq(evidenceRecords.branchId, branchId), lt(evidenceRecords.capturedAt, cutoff)),
      )
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'evidence.retention_purge',
      entityType: 'branch',
      entityId: branchId,
      afterState: { retentionDays, purgedCount: deleted.length },
    });

    return { purgedCount: deleted.length };
  },
};
