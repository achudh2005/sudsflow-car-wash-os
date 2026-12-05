import { Router } from 'express';
import { PERMISSIONS, adjustInventorySchema, createInventoryItemSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { inventoryService } from './inventory.service.js';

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
