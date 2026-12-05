import { and, desc, eq } from 'drizzle-orm';
import { getDb, type SudsDb } from '../../db/index.js';
import { auditLogs } from '../../db/schema/index.js';

export interface AuditEntryInput {
  branchId?: string | null;
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class AuditService {
  /**
   * Appends an immutable audit log record. Never updates or deletes existing records.
   */
  async record(input: AuditEntryInput, db: SudsDb = getDb()): Promise<void> {
    await db.insert(auditLogs).values({
      branchId: input.branchId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      beforeState: input.beforeState ?? null,
      afterState: input.afterState ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  }

  async list(
    params: { branchId: string; limit?: number; entityType?: string },
    db: SudsDb = getDb(),
  ) {
    const conditions = [eq(auditLogs.branchId, params.branchId)];
    if (params.entityType) {
      conditions.push(eq(auditLogs.entityType, params.entityType));
    }

    return db
      .select()
      .from(auditLogs)
      .where(and(...conditions))
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.min(params.limit ?? 50, 200));
  }
}

export const auditService = new AuditService();
