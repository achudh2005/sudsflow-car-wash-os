import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, createSalaryTxSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { peopleService } from './people.service.js';
import { targetsService } from './targets.service.js';

export const peopleRouter = Router();

peopleRouter.get(
  '/performance',
  authenticate,
  requirePermission(PERMISSIONS.EMPLOYEES_READ),
  async (req, res, next) => {
    try {
      const data = await peopleService.getEmployeePerformance(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

peopleRouter.get(
  '/salaries/transactions',
  authenticate,
  requirePermission(PERMISSIONS.SALARY_READ),
  async (req, res, next) => {
    try {
      const list = await peopleService.listSalaryTransactions(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

peopleRouter.post(
  '/salaries/transactions',
  authenticate,
  requirePermission(PERMISSIONS.SALARY_MANAGE),
  validateBody(createSalaryTxSchema),
  async (req, res, next) => {
    try {
      const tx = await peopleService.recordSalaryTransaction(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, tx, 201);
    } catch (err) {
      next(err);
    }
  },
);

const upsertTargetSchema = z.object({
  employeeId: z.string().uuid().nullable().optional(),
  periodType: z.enum(['daily', 'weekly']).default('daily'),
  targetCars: z.number().int().min(1).max(200),
  maxAvgMinutes: z.number().int().min(5).max(300).default(45),
  bonusPerExtraCarPaise: z.number().int().min(0),
  zeroReworkBonusPaise: z.number().int().min(0),
  reworkPenaltyPaise: z.number().int().min(0).default(0),
  showScoreboardToStaff: z.boolean().default(false),
});

const createPayoutSchema = z.object({
  employeeId: z.string().uuid(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  carsCredited: z.number().min(0),
  reworkCount: z.number().int().min(0).default(0),
});

peopleRouter.get('/targets', authenticate, async (req, res, next) => {
  try {
    const list = await targetsService.listTargets(req.auth!.branchId);
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

peopleRouter.post(
  '/targets',
  authenticate,
  requirePermission(PERMISSIONS.SALARY_MANAGE),
  validateBody(upsertTargetSchema),
  async (req, res, next) => {
    try {
      const created = await targetsService.upsertTarget({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

peopleRouter.get('/targets/live', authenticate, async (req, res, next) => {
  try {
    const live = await targetsService.getLiveProgress({
      branchId: req.auth!.branchId,
      userId: req.auth!.userId,
      roleSlug: req.auth!.roleSlug,
    });
    sendSuccess(res, live);
  } catch (err) {
    next(err);
  }
});

peopleRouter.get('/incentives/payouts', authenticate, async (req, res, next) => {
  try {
    const canManage = req.auth!.permissions.has(PERMISSIONS.SALARY_MANAGE);
    const list = await targetsService.listPayouts({
      branchId: req.auth!.branchId,
      userId: req.auth!.userId,
      canManage,
    });
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

peopleRouter.post(
  '/incentives/payouts',
  authenticate,
  requirePermission(PERMISSIONS.SALARY_MANAGE),
  validateBody(createPayoutSchema),
  async (req, res, next) => {
    try {
      const created = await targetsService.createIncentivePayout({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

peopleRouter.post(
  '/incentives/payouts/:id/approve',
  authenticate,
  requirePermission(PERMISSIONS.SALARY_MANAGE),
  async (req, res, next) => {
    try {
      const approved = await targetsService.approvePayout({
        id: String(req.params.id),
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
      });
      sendSuccess(res, approved);
    } catch (err) {
      next(err);
    }
  },
);
