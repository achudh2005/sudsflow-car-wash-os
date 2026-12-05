import { Router } from 'express';
import { PERMISSIONS, createVehicleSchema, updateVehicleSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { vehiclesService } from './vehicles.service.js';

export const vehiclesRouter = Router();

vehiclesRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_READ),
  async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const list = await vehiclesService.list(req.auth!.branchId, search);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

vehiclesRouter.get(
  '/lookup',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_READ),
  async (req, res, next) => {
    try {
      const plate = typeof req.query.plate === 'string' ? req.query.plate : '';
      const found = await vehiclesService.lookupByPlate(req.auth!.branchId, plate);
      sendSuccess(res, found);
    } catch (err) {
      next(err);
    }
  },
);

vehiclesRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_WRITE),
  validateBody(createVehicleSchema),
  async (req, res, next) => {
    try {
      const created = await vehiclesService.create(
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

vehiclesRouter.put(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_WRITE),
  validateBody(updateVehicleSchema),
  async (req, res, next) => {
    try {
      const updated = await vehiclesService.update(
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
