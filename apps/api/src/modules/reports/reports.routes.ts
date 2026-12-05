import { Router } from 'express';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { sendSuccess } from '../../utils/response.js';
import { reportsService } from './reports.service.js';

export const reportsRouter = Router();

reportsRouter.get(
  '/analytics',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (req, res, next) => {
    try {
      const from = typeof req.query.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to : undefined;
      const data = await reportsService.getAnalytics(req.auth!.branchId, from, to);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

reportsRouter.get(
  '/daily',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (req, res, next) => {
    try {
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      const report = await reportsService.getDailyBusinessReport(req.auth!.branchId, date);
      sendSuccess(res, report);
    } catch (err) {
      next(err);
    }
  },
);
