import { Router } from 'express';
import {
  PERMISSIONS,
  createEmployeeSchema,
  resetEmployeePasswordSchema,
  updateEmployeePermissionsSchema,
  updateEmployeeSchema,
} from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { employeesService } from './employees.service.js';

export const employeesRouter = Router();

employeesRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.EMPLOYEES_READ),
  async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const list = await employeesService.list(req.auth!.branchId, search);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

employeesRouter.get(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.EMPLOYEES_READ),
  async (req, res, next) => {
    try {
      const emp = await employeesService.getById(req.auth!.branchId, String(req.params.id));
      sendSuccess(res, emp);
    } catch (err) {
      next(err);
    }
  },
);

employeesRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.EMPLOYEES_MANAGE),
  validateBody(createEmployeeSchema),
  async (req, res, next) => {
    try {
      const created = await employeesService.create(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

employeesRouter.put(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.EMPLOYEES_MANAGE),
  validateBody(updateEmployeeSchema),
  async (req, res, next) => {
    try {
      const updated = await employeesService.update(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

employeesRouter.put(
  '/:id/permissions',
  authenticate,
  requirePermission(PERMISSIONS.EMPLOYEES_PERMISSIONS),
  validateBody(updateEmployeePermissionsSchema),
  async (req, res, next) => {
    try {
      const updated = await employeesService.updatePermissions(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

employeesRouter.post(
  '/:id/reset-password',
  authenticate,
  requirePermission(PERMISSIONS.EMPLOYEES_MANAGE),
  validateBody(resetEmployeePasswordSchema),
  async (req, res, next) => {
    try {
      await employeesService.resetPassword(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        req.body.temporaryPassword,
        req.body.forcePasswordChange,
      );
      sendSuccess(res, { reset: true });
    } catch (err) {
      next(err);
    }
  },
);
