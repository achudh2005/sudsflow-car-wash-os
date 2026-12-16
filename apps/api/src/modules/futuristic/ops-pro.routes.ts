import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { opsProService } from './ops-pro.service.js';

export const opsProRouter = Router();

const telemetrySchema = z.object({
  bayNumber: z.string().min(1).max(24),
  waterPsi: z.number().int().min(0).max(5000),
  foamRatioPct: z.number().int().min(0).max(100),
  powerKwX10: z.number().int().min(0).max(1000),
});

const dosageSchema = z.object({
  category: z.enum(['two_wheeler', 'hatchback', 'sedan', 'suv', 'muv', 'pickup']),
  dirtLevel: z.enum(['light', 'medium', 'heavy']),
});

const workloadSchema = z.object({
  washesWithoutBreak: z.number().int().min(0).max(50),
  hoursWorked: z.number().min(0).max(24),
});

const createSwapSchema = z.object({
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(3).max(300),
});

const keyRackSchema = z.object({
  slotCode: z.string().min(1).max(16),
  orderId: z.string().uuid().nullable(),
});

const bottleneckSchema = z.object({
  queueLength: z.number().int().min(0).max(200),
  activeBays: z.number().int().min(1).max(20),
  avgMinutesPerCar: z.number().int().min(5).max(300),
  extraStaffBoostPct: z.number().min(0).max(80).optional(),
});

opsProRouter.get(
  '/telemetry',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const readings = await opsProService.listTelemetry(req.auth!.branchId);
      sendSuccess(res, { readings });
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.post(
  '/telemetry',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  validateBody(telemetrySchema),
  async (req, res, next) => {
    try {
      const row = await opsProService.recordTelemetry({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, row, 201);
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.post(
  '/chemical-dosage',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  validateBody(dosageSchema),
  (req, res) => {
    sendSuccess(res, opsProService.getChemicalDosage(req.body.category, req.body.dirtLevel));
  },
);

opsProRouter.post(
  '/staff-workload',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  validateBody(workloadSchema),
  (req, res) => {
    sendSuccess(
      res,
      opsProService.getStaffWorkload(req.body.washesWithoutBreak, req.body.hoursWorked),
    );
  },
);

opsProRouter.get(
  '/shift-swaps',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  async (req, res, next) => {
    try {
      const swaps = await opsProService.listShiftSwaps(req.auth!.branchId);
      sendSuccess(res, { swaps });
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.post(
  '/shift-swaps',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  validateBody(createSwapSchema),
  async (req, res, next) => {
    try {
      const swap = await opsProService.createShiftSwap({
        branchId: req.auth!.branchId,
        requesterUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, swap, 201);
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.post(
  '/shift-swaps/:id/claim',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  async (req, res, next) => {
    try {
      const swap = await opsProService.claimShiftSwap({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        swapId: String(req.params.id),
      });
      sendSuccess(res, swap);
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.get(
  '/key-rack',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const slots = await opsProService.listKeyRack(req.auth!.branchId);
      sendSuccess(res, { slots });
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.post(
  '/key-rack',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  validateBody(keyRackSchema),
  async (req, res, next) => {
    try {
      const slot = await opsProService.assignKeyRack({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, slot);
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.get(
  '/optimal-bay',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const data = await opsProService.getOptimalBay(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.get(
  '/reorder-drafts',
  authenticate,
  requirePermission(PERMISSIONS.INVENTORY_READ),
  async (req, res, next) => {
    try {
      const data = await opsProService.getLowStockReorderDrafts(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

opsProRouter.post(
  '/simulate-bottleneck',
  authenticate,
  requirePermission(PERMISSIONS.DASHBOARD_OWNER_READ),
  validateBody(bottleneckSchema),
  (req, res) => {
    sendSuccess(res, opsProService.simulateBottleneck(req.body));
  },
);

opsProRouter.get(
  '/sops',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  (_req, res) => {
    sendSuccess(res, { sops: opsProService.getDigitalSops() });
  },
);
