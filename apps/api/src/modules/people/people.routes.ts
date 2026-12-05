import { Router } from 'express';
import { PERMISSIONS, createSalaryTxSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { peopleService } from './people.service.js';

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
