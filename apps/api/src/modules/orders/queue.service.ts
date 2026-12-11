import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  formatIndianPlate,
  normalizeIndianPlate,
  normalizePhoneE164,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  branches,
  servicePackages,
  virtualQueueTokens,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { ordersService } from './orders.service.js';
import { AppError } from '../../utils/errors.js';

function maskPlate(plate: string): string {
  const parts = plate.trim().split(/\s+/);
  if (parts.length <= 2) return `${plate.slice(0, 2)} ** ${plate.slice(-2)}`;
  return `${parts[0]} ${parts[1]} ** ${parts[parts.length - 1]}`;
}

export const queueService = {
  async resolveDefaultBranchId(): Promise<string> {
    const db = getDb();
    const [b] = await db.select({ id: branches.id }).from(branches).limit(1);
    if (!b) throw new AppError(404, 'BRANCH_NOT_FOUND', 'No active studio branch configured.');
    return b.id;
  },

  async joinQueue(input: {
    branchId?: string;
    plateNumber: string;
    phone: string;
    priority?: number;
  }) {
    const db = getDb();
    const branchId = input.branchId ?? (await this.resolveDefaultBranchId());
    const plateNorm = normalizeIndianPlate(input.plateNumber);
    const plateFmt = formatIndianPlate(plateNorm);
    const phone = normalizePhoneE164(input.phone);

    // Count existing tokens today to generate unique sequential token Q-001, Q-002...
    const existing = await db
      .select({
        id: virtualQueueTokens.id,
        positionOrder: virtualQueueTokens.positionOrder,
      })
      .from(virtualQueueTokens)
      .where(eq(virtualQueueTokens.branchId, branchId))
      .orderBy(desc(virtualQueueTokens.positionOrder));

    const nextSeq = (existing[0]?.positionOrder ?? 0) + 1;
    const tokenNumber = `Q-${String(nextSeq).padStart(3, '0')}`;

    const [created] = await db
      .insert(virtualQueueTokens)
      .values({
        branchId,
        tokenNumber,
        plateNumber: plateNorm,
        plateFormatted: plateFmt,
        phone,
        priority: input.priority ?? 0,
        positionOrder: nextSeq,
        status: 'waiting',
      })
      .returning();

    const pos = await this.getTokenPosition(created!.id);
    return { ...created!, ...pos };
  },

  async getTokenPosition(tokenId: string) {
    const db = getDb();
    const [token] = await db
      .select()
      .from(virtualQueueTokens)
      .where(eq(virtualQueueTokens.id, tokenId))
      .limit(1);
    if (!token) throw new AppError(404, 'QUEUE_TOKEN_NOT_FOUND', 'Queue token not found.');

    const waitingList = await db
      .select()
      .from(virtualQueueTokens)
      .where(
        and(
          eq(virtualQueueTokens.branchId, token.branchId),
          eq(virtualQueueTokens.status, 'waiting'),
        ),
      )
      .orderBy(desc(virtualQueueTokens.priority), asc(virtualQueueTokens.positionOrder));

    const idx = waitingList.findIndex((t) => t.id === token.id);
    const aheadCount = idx >= 0 ? idx : 0;
    const estimatedWaitMinutes = token.status === 'called' ? 0 : (aheadCount + 1) * 15;

    return {
      token,
      position: idx >= 0 ? idx + 1 : 0,
      aheadCount,
      estimatedWaitMinutes,
    };
  },

  async getLoungeBoard(branchId?: string) {
    const db = getDb();
    const resolvedBranchId = branchId ?? (await this.resolveDefaultBranchId());
    const rows = await db
      .select()
      .from(virtualQueueTokens)
      .where(
        and(
          eq(virtualQueueTokens.branchId, resolvedBranchId),
          inArray(virtualQueueTokens.status, ['waiting', 'called']),
        ),
      )
      .orderBy(desc(virtualQueueTokens.priority), asc(virtualQueueTokens.positionOrder))
      .limit(20);

    // TV board: strictly tokens + masked plates + bay, NEVER names or phone numbers
    return rows.map((r, i) => ({
      id: r.id,
      tokenNumber: r.tokenNumber,
      maskedPlate: maskPlate(r.plateFormatted),
      status: r.status,
      bayNumber: r.bayNumber,
      position: r.status === 'waiting' ? i + 1 : 0,
    }));
  },

  async listStaffQueue(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(virtualQueueTokens)
      .where(eq(virtualQueueTokens.branchId, branchId))
      .orderBy(desc(virtualQueueTokens.priority), asc(virtualQueueTokens.positionOrder))
      .limit(50);
  },

  async callNext(input: { branchId: string; actorUserId: string; bayNumber?: string }) {
    const db = getDb();
    const [nextToken] = await db
      .select()
      .from(virtualQueueTokens)
      .where(
        and(
          eq(virtualQueueTokens.branchId, input.branchId),
          eq(virtualQueueTokens.status, 'waiting'),
        ),
      )
      .orderBy(desc(virtualQueueTokens.priority), asc(virtualQueueTokens.positionOrder))
      .limit(1);

    if (!nextToken) {
      throw new AppError(404, 'QUEUE_EMPTY', 'No waiting tokens in the virtual queue.');
    }

    const now = new Date();
    const [updated] = await db
      .update(virtualQueueTokens)
      .set({
        status: 'called',
        bayNumber: input.bayNumber ?? 'Bay 1',
        calledAt: now,
        updatedAt: now,
      })
      .where(eq(virtualQueueTokens.id, nextToken.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'queue.called_next',
      entityType: 'virtual_queue_token',
      entityId: nextToken.id,
      afterState: { tokenNumber: nextToken.tokenNumber, bayNumber: updated!.bayNumber },
    });

    return updated!;
  },

  async applyAction(input: {
    branchId: string;
    actorUserId: string;
    tokenId: string;
    action: 'skip' | 'no_show' | 'rejoin' | 'move_up' | 'move_down';
    reason?: string;
  }) {
    const db = getDb();
    const [token] = await db
      .select()
      .from(virtualQueueTokens)
      .where(
        and(
          eq(virtualQueueTokens.id, input.tokenId),
          eq(virtualQueueTokens.branchId, input.branchId),
        ),
      )
      .limit(1);
    if (!token) throw new AppError(404, 'QUEUE_TOKEN_NOT_FOUND', 'Queue token not found.');

    const now = new Date();
    const patch: Record<string, unknown> = {
      reason: input.reason ?? token.reason,
      updatedAt: now,
    };

    if (input.action === 'skip') patch.status = 'skipped';
    if (input.action === 'no_show') patch.status = 'no_show';
    if (input.action === 'rejoin') patch.status = 'waiting';
    if (input.action === 'move_up') patch.priority = token.priority + 1;
    if (input.action === 'move_down') patch.priority = Math.max(0, token.priority - 1);

    const [updated] = await db
      .update(virtualQueueTokens)
      .set(patch)
      .where(eq(virtualQueueTokens.id, token.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: `queue.${input.action}`,
      entityType: 'virtual_queue_token',
      entityId: token.id,
      afterState: { status: updated!.status, priority: updated!.priority, reason: input.reason },
    });

    return updated!;
  },

  async convertToOrder(input: {
    branchId: string;
    actorUserId: string;
    tokenId: string;
    packageId?: string;
  }) {
    const db = getDb();
    const [token] = await db
      .select()
      .from(virtualQueueTokens)
      .where(
        and(
          eq(virtualQueueTokens.id, input.tokenId),
          eq(virtualQueueTokens.branchId, input.branchId),
        ),
      )
      .limit(1);
    if (!token) throw new AppError(404, 'QUEUE_TOKEN_NOT_FOUND', 'Queue token not found.');
    if (token.convertedOrderId) {
      throw new AppError(409, 'ALREADY_CONVERTED', 'Queue token already converted to an order.');
    }

    let pkgId = input.packageId;
    if (!pkgId) {
      const [pkg] = await db
        .select({ id: servicePackages.id })
        .from(servicePackages)
        .where(
          and(
            eq(servicePackages.branchId, input.branchId),
            eq(servicePackages.isActive, true),
          ),
        )
        .limit(1);
      if (!pkg) throw new AppError(400, 'NO_PACKAGE', 'No active package available.');
      pkgId = pkg.id;
    }

    const order = (await ordersService.quickCheckIn(input.branchId, input.actorUserId, {
      plateNumber: token.plateFormatted,
      customerName: `Queue Guest (${token.tokenNumber})`,
      customerPhone: token.phone,
      preferredLanguage: 'en',
      brand: 'Walk-in',
      model: 'Vehicle',
      category: 'hatchback',
      packageId: pkgId,
      addonIds: [],
      valuablesChecklist: [],
      damageNotes: [],
      bayNumber: token.bayNumber ?? undefined,
    })) as { id: string };

    const [updated] = await db
      .update(virtualQueueTokens)
      .set({
        status: 'converted',
        convertedOrderId: order.id,
        updatedAt: new Date(),
      })
      .where(eq(virtualQueueTokens.id, token.id))
      .returning();

    return { token: updated!, order };
  },
};
