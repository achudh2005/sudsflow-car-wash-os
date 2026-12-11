import { Router } from 'express';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { sendSuccess } from '../../utils/response.js';
import { reportsService } from './reports.service.js';
import { forecastService } from './forecast.service.js';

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

reportsRouter.get(
  '/forecast',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (req, res, next) => {
    try {
      const startDate =
        typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const forecast = await forecastService.get14DayForecast(req.auth!.branchId, startDate);
      sendSuccess(res, forecast);
    } catch (err) {
      next(err);
    }
  },
);
