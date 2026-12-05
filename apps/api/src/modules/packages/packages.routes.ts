import { Router } from 'express';
import { PERMISSIONS, createPackageSchema, updatePackageSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { packagesService } from './packages.service.js';

export const packagesRouter = Router();

packagesRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.PACKAGES_READ),
  async (req, res, next) => {
    try {
      const data = await packagesService.list(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

packagesRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.PACKAGES_MANAGE),
  validateBody(createPackageSchema),
  async (req, res, next) => {
    try {
      const created = await packagesService.create(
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

packagesRouter.put(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.PACKAGES_MANAGE),
  validateBody(updatePackageSchema),
  async (req, res, next) => {
    try {
      const updated = await packagesService.update(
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
