import { Router } from 'express';
import { eq } from 'drizzle-orm';
import {
  PERMISSIONS,
  outboxSyncSchema,
  quickCheckInOrderSchema,
  updateOrderStatusSchema,
  type OutboxSyncInput,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import { outboxEvents } from '../../db/schema/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { ordersService } from '../orders/orders.service.js';

export const syncRouter = Router();

syncRouter.post(
  '/outbox',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  validateBody(outboxSyncSchema),
  async (req, res, next) => {
    try {
      const db = getDb();
      const body = req.body as OutboxSyncInput;
      const results: Array<{ idempotencyKey: string; status: 'processed' | 'duplicate' | 'error'; message?: string }> = [];

      for (const evt of body.events) {
        const [existing] = await db
          .select({ id: outboxEvents.id })
          .from(outboxEvents)
          .where(eq(outboxEvents.idempotencyKey, evt.idempotencyKey))
          .limit(1);

        if (existing) {
          results.push({ idempotencyKey: evt.idempotencyKey, status: 'duplicate' });
          continue;
        }

        try {
          if (evt.eventType === 'order:check_in') {
            const parsed = quickCheckInOrderSchema.parse({
              ...evt.payload,
              idempotencyKey: evt.idempotencyKey,
            });
            await ordersService.quickCheckIn(req.auth!.branchId, req.auth!.userId, parsed);
          } else if (evt.eventType === 'order:status_update') {
            const orderId = String(evt.payload.orderId ?? '');
            const parsed = updateOrderStatusSchema.parse(evt.payload);
            await ordersService.updateStatus(
              req.auth!.branchId,
              req.auth!.userId,
              req.auth!.roleSlug === 'owner',
              orderId,
              parsed,
            );
            await db.insert(outboxEvents).values({
              branchId: req.auth!.branchId,
              idempotencyKey: evt.idempotencyKey,
              eventType: evt.eventType,
              payload: evt.payload,
            });
          }
          results.push({ idempotencyKey: evt.idempotencyKey, status: 'processed' });
        } catch (err) {
          results.push({
            idempotencyKey: evt.idempotencyKey,
            status: 'error',
            message: err instanceof Error ? err.message : 'Sync failed',
          });
        }
      }

      sendSuccess(res, { results });
    } catch (err) {
      next(err);
    }
  },
);
