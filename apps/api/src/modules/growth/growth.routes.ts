import { Router } from 'express';
import { PERMISSIONS, createCouponSchema, redeemCouponSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { growthService } from './growth.service.js';

export const growthRouter = Router();

growthRouter.get(
  '/segments',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const data = await growthService.getSegments(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.get(
  '/coupons',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const list = await growthService.listCoupons(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/coupons',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  validateBody(createCouponSchema),
  async (req, res, next) => {
    try {
      const created = await growthService.createCoupon(req.auth!.branchId, req.body);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/coupons/redeem',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  validateBody(redeemCouponSchema),
  async (req, res, next) => {
    try {
      const result = await growthService.redeemCoupon(req.auth!.branchId, req.body);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.get(
  '/loyalty',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const list = await growthService.listLoyalty(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.get(
  '/campaigns',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const list = await growthService.listCampaigns(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);
