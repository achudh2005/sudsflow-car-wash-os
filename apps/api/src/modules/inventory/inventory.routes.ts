import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, adjustInventorySchema, createInventoryItemSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { inventoryService } from './inventory.service.js';
import { equipmentService } from './equipment.service.js';

export const inventoryRouter = Router();

inventoryRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.INVENTORY_READ),
  async (req, res, next) => {
    try {
      const data = await inventoryService.list(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

inventoryRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.INVENTORY_MANAGE),
  validateBody(createInventoryItemSchema),
  async (req, res, next) => {
    try {
      const created = await inventoryService.createItem(req.auth!.branchId, req.body);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

inventoryRouter.post(
  '/:id/adjust',
  authenticate,
  requirePermission(PERMISSIONS.INVENTORY_MANAGE),
  validateBody(adjustInventorySchema),
  async (req, res, next) => {
    try {
      const updated = await inventoryService.adjustStock(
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

const createEquipmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(40),
  bayNumber: z.string().trim().max(24).nullable().optional(),
  purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  purchasePricePaise: z.number().int().min(0).optional(),
  warrantyExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  vendorContact: z.string().trim().max(120).nullable().optional(),
  maintenanceIntervalDays: z.number().int().min(1).max(365).optional(),
});

inventoryRouter.get(
  '/equipment',
  authenticate,
  requirePermission(PERMISSIONS.INVENTORY_READ),
  async (req, res, next) => {
    try {
      const data = await equipmentService.listEquipment(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

inventoryRouter.post(
  '/equipment',
  authenticate,
  requirePermission(PERMISSIONS.INVENTORY_MANAGE),
  validateBody(createEquipmentSchema),
  async (req, res, next) => {
    try {
      const created = await equipmentService.createEquipment({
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

inventoryRouter.post(
  '/equipment/:id/issue',
  authenticate,
  async (req, res, next) => {
    try {
      const result = await equipmentService.reportIssue({
        branchId: req.auth!.branchId,
        equipmentId: String(req.params.id),
        actorUserId: req.auth!.userId,
        status: req.body?.status === 'out_of_service' ? 'out_of_service' : 'needs_attention',
        notes: String(req.body?.notes ?? 'Issue reported'),
        photoUrl: typeof req.body?.photoUrl === 'string' ? req.body.photoUrl : undefined,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
);

inventoryRouter.post(
  '/equipment/:id/service',
  authenticate,
  requirePermission(PERMISSIONS.INVENTORY_MANAGE),
  async (req, res, next) => {
    try {
      const result = await equipmentService.completeService({
        branchId: req.auth!.branchId,
        equipmentId: String(req.params.id),
        actorUserId: req.auth!.userId,
        notes: String(req.body?.notes ?? 'Routine service completed'),
        costPaise: Number(req.body?.costPaise ?? 0),
        confirmExpense: Boolean(req.body?.confirmExpense),
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
);
