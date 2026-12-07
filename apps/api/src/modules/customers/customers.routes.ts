import { Router } from 'express';
import { PERMISSIONS, createCustomerSchema, updateCustomerSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { customersService } from './customers.service.js';

export const customersRouter = Router();

customersRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const list = await customersService.list(req.auth!.branchId, search);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

customersRouter.get(
  '/lookup-phone',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const phone = typeof req.query.phone === 'string' ? req.query.phone : '';
      const customer = phone ? await customersService.findByPhone(req.auth!.branchId, phone) : null;
      sendSuccess(res, customer);
    } catch (err) {
      next(err);
    }
  },
);

customersRouter.get(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const customer = await customersService.getById(req.auth!.branchId, String(req.params.id));
      sendSuccess(res, customer);
    } catch (err) {
      next(err);
    }
  },
);

customersRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validateBody(createCustomerSchema),
  async (req, res, next) => {
    try {
      const created = await customersService.create(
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

customersRouter.put(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validateBody(updateCustomerSchema),
  async (req, res, next) => {
    try {
      const updated = await customersService.update(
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

customersRouter.get(
  '/:id/dpdp-export',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req, res, next) => {
    try {
      const payload = await customersService.exportDpdpData(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
      );
      sendSuccess(res, payload);
    } catch (err) {
      next(err);
    }
  },
);

customersRouter.post(
  '/:id/dpdp-anonymize',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req, res, next) => {
    try {
      const updated = await customersService.anonymizeDpdp(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
