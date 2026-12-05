import { Router } from 'express';
import { PERMISSIONS, createReminderRuleSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { remindersService } from './reminders.service.js';

export const remindersRouter = Router();

remindersRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const data = await remindersService.getFunnelAndJobs(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

remindersRouter.post(
  '/rules',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  validateBody(createReminderRuleSchema),
  async (req, res, next) => {
    try {
      const rule = await remindersService.createRule(req.auth!.branchId, req.body);
      sendSuccess(res, rule, 201);
    } catch (err) {
      next(err);
    }
  },
);

remindersRouter.post(
  '/schedule/:orderId',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const jobs = await remindersService.scheduleForCompletedOrder(
        req.auth!.branchId,
        String(req.params.orderId),
      );
      sendSuccess(res, jobs, 201);
    } catch (err) {
      next(err);
    }
  },
);

remindersRouter.post(
  '/run-due',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const asOf = req.body?.asOfDate ? new Date(String(req.body.asOfDate)) : new Date();
      const result = await remindersService.processDueReminders(req.auth!.branchId, asOf);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);
