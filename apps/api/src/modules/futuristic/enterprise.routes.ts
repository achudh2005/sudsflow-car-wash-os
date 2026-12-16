import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { enterpriseService } from './enterprise.service.js';

export const enterpriseRouter = Router();
export const publicStudioMetricsRouter = Router();

const createFleetSchema = z.object({
  companyName: z.string().min(2).max(120),
  gstin: z.string().max(24).optional(),
  contactPhone: z.string().min(8).max(20),
  monthlyCreditLimitPaise: z.number().int().min(0).max(100000000),
});

const issueWarrantySchema = z.object({
  vehicleId: z.string().uuid(),
  packageName: z.string().min(2).max(120),
  years: z.number().int().min(1).max(10),
});

const dynamicPricingSchema = z.object({
  utilisationPct: z.number().min(0).max(100),
});

const reviewReplySchema = z.object({
  customerName: z.string().min(1).max(80),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});

const partnerVoucherSchema = z.object({
  partnerName: z.string().min(2).max(80),
  offerTitle: z.string().min(2).max(120),
});

const voiceKpiSchema = z.object({
  question: z.string().min(2).max(240),
});

enterpriseRouter.get(
  '/ev-safety',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  (_req, res) => {
    sendSuccess(res, enterpriseService.getEvSafetyProtocol());
  },
);

enterpriseRouter.get(
  '/fleets',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const fleets = await enterpriseService.listFleetAccounts(req.auth!.branchId);
      sendSuccess(res, { fleets });
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.post(
  '/fleets',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validateBody(createFleetSchema),
  async (req, res, next) => {
    try {
      const fleet = await enterpriseService.createFleetAccount({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, fleet, 201);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.get(
  '/warranties',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_READ),
  async (req, res, next) => {
    try {
      const warranties = await enterpriseService.listWarranties(req.auth!.branchId);
      sendSuccess(res, { warranties });
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.post(
  '/warranties',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_WRITE),
  validateBody(issueWarrantySchema),
  async (req, res, next) => {
    try {
      const warranty = await enterpriseService.issueCoatingWarranty({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, warranty, 201);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.post(
  '/dynamic-pricing',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  validateBody(dynamicPricingSchema),
  (req, res) => {
    sendSuccess(res, enterpriseService.getDynamicPricing(req.body.utilisationPct));
  },
);

enterpriseRouter.get(
  '/referrals',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const data = await enterpriseService.getReferralTree(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.post(
  '/review-reply',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  validateBody(reviewReplySchema),
  (req, res) => {
    sendSuccess(res, enterpriseService.draftReviewReply(req.body));
  },
);

enterpriseRouter.get(
  '/churn-radar',
  authenticate,
  requirePermission(PERMISSIONS.DASHBOARD_OWNER_READ),
  async (req, res, next) => {
    try {
      const data = await enterpriseService.getChurnRadar(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.get(
  '/branch-benchmarks',
  authenticate,
  requirePermission(PERMISSIONS.DASHBOARD_OWNER_READ),
  async (_req, res, next) => {
    try {
      const data = await enterpriseService.getBranchBenchmarks();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.get(
  '/eod-digest',
  authenticate,
  requirePermission(PERMISSIONS.DASHBOARD_OWNER_READ),
  async (req, res, next) => {
    try {
      const data = await enterpriseService.getEodDigest(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.get(
  '/gstr1-export',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (req, res, next) => {
    try {
      const data = await enterpriseService.exportGstr1(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.get(
  '/partner-vouchers',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const vouchers = await enterpriseService.listPartnerVouchers(req.auth!.branchId);
      sendSuccess(res, { vouchers });
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.post(
  '/partner-vouchers',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  validateBody(partnerVoucherSchema),
  async (req, res, next) => {
    try {
      const voucher = await enterpriseService.createPartnerVoucher({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, voucher, 201);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.post(
  '/voice-kpi',
  authenticate,
  requirePermission(PERMISSIONS.DASHBOARD_OWNER_READ),
  validateBody(voiceKpiSchema),
  async (req, res, next) => {
    try {
      const data = await enterpriseService.queryVoiceKpi(req.auth!.branchId, req.body.question);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

enterpriseRouter.get(
  '/backup-heartbeat',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_READ),
  async (_req, res, next) => {
    try {
      const data = await enterpriseService.getBackupHeartbeat();
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

publicStudioMetricsRouter.get('/studio-metrics', async (_req, res, next) => {
  try {
    const data = await enterpriseService.getPublicStudioMetrics();
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});
