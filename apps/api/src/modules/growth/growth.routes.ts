import { Router } from 'express';
import { PERMISSIONS, createCouponSchema, redeemCouponSchema } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { growthService } from './growth.service.js';
import { flashAutopilotService } from './flash-autopilot.service.js';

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

growthRouter.get(
  '/flash-autopilot',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const data = await flashAutopilotService.getDashboard(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/flash-autopilot/propose',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const result = await flashAutopilotService.proposeOrTrigger({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        autopilot: Boolean(req.body?.autopilot),
        utilisationThresholdPct:
          typeof req.body?.utilisationThresholdPct === 'number'
            ? req.body.utilisationThresholdPct
            : undefined,
        discountPercent:
          typeof req.body?.discountPercent === 'number' ? req.body.discountPercent : undefined,
        maxMessages: typeof req.body?.maxMessages === 'number' ? req.body.maxMessages : undefined,
        dailyBudgetPaise:
          typeof req.body?.dailyBudgetPaise === 'number' ? req.body.dailyBudgetPaise : undefined,
        minGapDays: typeof req.body?.minGapDays === 'number' ? req.body.minGapDays : undefined,
        currentHourIst:
          typeof req.body?.currentHourIst === 'number' ? req.body.currentHourIst : undefined,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/flash-autopilot/:id/approve',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const result = await flashAutopilotService.approveAndDispatch({
        branchId: req.auth!.branchId,
        campaignId: String(req.params.id),
        actorUserId: req.auth!.userId,
        currentHourIst:
          typeof req.body?.currentHourIst === 'number' ? req.body.currentHourIst : undefined,
      });
      sendSuccess(res, result);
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
  '/flash-autopilot',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const data = await flashAutopilotService.getDashboard(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/flash-autopilot/propose',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const result = await flashAutopilotService.proposeOrTrigger({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        autopilot: Boolean(req.body?.autopilot),
        utilisationThresholdPct:
          typeof req.body?.utilisationThresholdPct === 'number'
            ? req.body.utilisationThresholdPct
            : undefined,
        discountPercent:
          typeof req.body?.discountPercent === 'number' ? req.body.discountPercent : undefined,
        maxMessages: typeof req.body?.maxMessages === 'number' ? req.body.maxMessages : undefined,
        dailyBudgetPaise:
          typeof req.body?.dailyBudgetPaise === 'number' ? req.body.dailyBudgetPaise : undefined,
        minGapDays: typeof req.body?.minGapDays === 'number' ? req.body.minGapDays : undefined,
        currentHourIst:
          typeof req.body?.currentHourIst === 'number' ? req.body.currentHourIst : undefined,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/flash-autopilot/:id/approve',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const result = await flashAutopilotService.approveAndDispatch({
        branchId: req.auth!.branchId,
        campaignId: String(req.params.id),
        actorUserId: req.auth!.userId,
        currentHourIst:
          typeof req.body?.currentHourIst === 'number' ? req.body.currentHourIst : undefined,
      });
      sendSuccess(res, result);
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

growthRouter.get(
  '/flash-autopilot',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const data = await flashAutopilotService.getDashboard(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/flash-autopilot/propose',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const result = await flashAutopilotService.proposeOrTrigger({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        autopilot: Boolean(req.body?.autopilot),
        utilisationThresholdPct:
          typeof req.body?.utilisationThresholdPct === 'number'
            ? req.body.utilisationThresholdPct
            : undefined,
        discountPercent:
          typeof req.body?.discountPercent === 'number' ? req.body.discountPercent : undefined,
        maxMessages: typeof req.body?.maxMessages === 'number' ? req.body.maxMessages : undefined,
        dailyBudgetPaise:
          typeof req.body?.dailyBudgetPaise === 'number' ? req.body.dailyBudgetPaise : undefined,
        minGapDays: typeof req.body?.minGapDays === 'number' ? req.body.minGapDays : undefined,
        currentHourIst:
          typeof req.body?.currentHourIst === 'number' ? req.body.currentHourIst : undefined,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
);

growthRouter.post(
  '/flash-autopilot/:id/approve',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const result = await flashAutopilotService.approveAndDispatch({
        branchId: req.auth!.branchId,
        campaignId: String(req.params.id),
        actorUserId: req.auth!.userId,
        currentHourIst:
          typeof req.body?.currentHourIst === 'number' ? req.body.currentHourIst : undefined,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);
