import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, createVehicleSchema, updateVehicleSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { vehiclesService } from './vehicles.service.js';
import { docExpiryService } from './doc-expiry.service.js';
import { careProfileService } from './care-profile.service.js';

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

const docDatesSchema = z.object({
  insuranceExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  pucExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  serviceDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  fitnessExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

vehiclesRouter.get(
  '/expiring',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_READ),
  async (req, res, next) => {
    try {
      const withinDays = Number(req.query.withinDays ?? 30);
      const asOf =
        typeof req.query.asOfDate === 'string'
          ? new Date(`${req.query.asOfDate}T00:00:00Z`)
          : new Date();
      const items = await docExpiryService.listExpiringVehicles(
        req.auth!.branchId,
        Number.isFinite(withinDays) ? withinDays : 30,
        asOf,
      );
      sendSuccess(res, items);
    } catch (err) {
      next(err);
    }
  },
);

vehiclesRouter.put(
  '/:id/documents',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_WRITE),
  validateBody(docDatesSchema),
  async (req, res, next) => {
    try {
      const updated = await docExpiryService.updateDocumentDates({
        vehicleId: String(req.params.id),
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        dates: req.body,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

vehiclesRouter.post(
  '/doc-reminders/run',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const asOf =
        typeof req.body?.asOfDate === 'string'
          ? new Date(`${req.body.asOfDate}T00:00:00Z`)
          : new Date();
      const summary = await docExpiryService.runDocExpiryReminders(
        req.auth!.branchId,
        req.auth!.userId,
        asOf,
      );
      sendSuccess(res, summary);
    } catch (err) {
      next(err);
    }
  },
);

const careProfileSchema = z.object({
  paintType: z.enum(['standard', 'matte', 'ceramic_coated', 'wrapped', 'vintage']).optional(),
  restrictions: z.array(z.string().trim().max(80)).max(20).optional(),
  standingInstructions: z.string().trim().max(1000).nullable().optional(),
  isCritical: z.boolean().optional(),
  preferredPackageId: z.string().uuid().nullable().optional(),
  preferredAddonIds: z.array(z.string().uuid()).max(20).optional(),
  preferredPickupTime: z.string().trim().max(32).nullable().optional(),
});

vehiclesRouter.get(
  '/:id/care-profile',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_READ),
  async (req, res, next) => {
    try {
      const profile = await careProfileService.getByVehicleId(
        req.auth!.branchId,
        String(req.params.id),
      );
      sendSuccess(res, profile);
    } catch (err) {
      next(err);
    }
  },
);

vehiclesRouter.put(
  '/:id/care-profile',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_WRITE),
  validateBody(careProfileSchema),
  async (req, res, next) => {
    try {
      const updated = await careProfileService.upsertByVehicleId({
        branchId: req.auth!.branchId,
        vehicleId: String(req.params.id),
        actorUserId: req.auth!.userId,
        data: req.body,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
