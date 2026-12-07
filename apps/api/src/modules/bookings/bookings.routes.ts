import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, createBookingSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { bookingsService } from './bookings.service.js';

const rescheduleSchema = z.object({
  scheduledAt: z.string().datetime(),
});

export const bookingsRouter = Router();

bookingsRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const list = await bookingsService.list(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

bookingsRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  validateBody(createBookingSchema),
  async (req, res, next) => {
    try {
      const created = await bookingsService.create(req.auth!.branchId, req.body);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

bookingsRouter.post(
  '/:id/cancel',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const cancelled = await bookingsService.cancel(req.auth!.branchId, String(req.params.id));
      sendSuccess(res, cancelled);
    } catch (err) {
      next(err);
    }
  },
);

bookingsRouter.patch(
  '/:id/reschedule',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  validateBody(rescheduleSchema),
  async (req, res, next) => {
    try {
      const updated = await bookingsService.reschedule(
        req.auth!.branchId,
        String(req.params.id),
        req.body.scheduledAt,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
