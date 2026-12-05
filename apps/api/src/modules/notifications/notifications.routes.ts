import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { sendSuccess } from '../../utils/response.js';
import { notificationsService } from './notifications.service.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const list = await notificationsService.listForUser(req.auth!.branchId, req.auth!.userId);
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.put('/read-all', authenticate, async (req, res, next) => {
  try {
    await notificationsService.markAllRead(req.auth!.userId);
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.put('/:id/read', authenticate, async (req, res, next) => {
  try {
    await notificationsService.markRead(req.auth!.userId, String(req.params.id));
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});
