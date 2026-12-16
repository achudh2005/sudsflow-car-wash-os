import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { cxService } from './cx.service.js';

export const cxRouter = Router();
export const publicCxRouter = Router();

const paintScanSchema = z.object({
  paintType: z.enum(['standard', 'matte', 'ceramic_coated', 'wrapped', 'vintage']),
  daysSinceLastWash: z.number().int().min(0).max(3650),
  parkedOutdoors: z.boolean(),
  monsoonSeason: z.boolean().optional(),
});

const voiceParseSchema = z.object({
  transcript: z.string().min(1).max(500),
});

const rainGuaranteeSchema = z.object({
  statusToken: z.string().min(8).max(128),
  weatherCondition: z.string().min(2).max(60),
});

const tipSchema = z.object({
  statusToken: z.string().min(8).max(128),
  amountPaise: z.number().int().min(1000).max(500000),
  message: z.string().max(240).optional(),
});

const issuePassSchema = z.object({
  customerId: z.string().uuid(),
  planName: z.string().min(2).max(80),
  totalWashes: z.number().int().min(1).max(100),
  validityDays: z.number().int().min(7).max(730),
});

const dispatchValetSchema = z.object({
  orderId: z.string().uuid(),
  tripType: z.enum(['pickup', 'drop']),
  driverName: z.string().min(2).max(80),
  pickupAddress: z.string().min(4).max(400),
});

const verifyValetSchema = z.object({
  otp: z.string().min(4).max(8),
});

const adjustWalletSchema = z.object({
  deltaPaise: z.number().int().min(-10000000).max(10000000),
  reason: z.string().min(2).max(160),
});

const recommendSchema = z.object({
  vehicleCategory: z.enum(['hatchback', 'sedan', 'suv', 'two_wheeler', 'luxury']),
  parkedOutdoors: z.boolean(),
  daysSinceWash: z.number().int().min(0).max(3650),
  hasPetsOrKids: z.boolean(),
});

const glossSchema = z.object({
  beforeScore: z.number().min(0).max(100),
  afterScore: z.number().min(0).max(100),
});

// ---- Staff & Owner authenticated routes (/api/cx) ----

cxRouter.post(
  '/paint-scan',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  validateBody(paintScanSchema),
  (req, res) => {
    sendSuccess(res, cxService.analyzePaint(req.body));
  },
);

cxRouter.post(
  '/voice-parse',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  validateBody(voiceParseSchema),
  (req, res) => {
    sendSuccess(res, cxService.parseVoice(req.body.transcript));
  },
);

cxRouter.post(
  '/recommend-package',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  validateBody(recommendSchema),
  async (req, res, next) => {
    try {
      const data = await cxService.recommendPackageForInput({
        branchId: req.auth!.branchId,
        ...req.body,
      });
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.post(
  '/gloss-score',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  validateBody(glossSchema),
  (req, res) => {
    sendSuccess(res, cxService.computeGloss(req.body.beforeScore, req.body.afterScore));
  },
);

cxRouter.get(
  '/tips',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const tips = await cxService.listTips(req.auth!.branchId);
      sendSuccess(res, { tips });
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.get(
  '/passes',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const customerId = typeof req.query.customerId === 'string' ? req.query.customerId : undefined;
      const passes = await cxService.listWashPasses(req.auth!.branchId, customerId);
      sendSuccess(res, { passes });
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.post(
  '/passes',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validateBody(issuePassSchema),
  async (req, res, next) => {
    try {
      const pass = await cxService.issueWashPass({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, pass, 201);
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.post(
  '/passes/:id/redeem',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  async (req, res, next) => {
    try {
      const pass = await cxService.redeemWashPass({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        passId: String(req.params.id),
      });
      sendSuccess(res, pass);
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.post(
  '/valet',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  validateBody(dispatchValetSchema),
  async (req, res, next) => {
    try {
      const trip = await cxService.dispatchValet({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        ...req.body,
      });
      sendSuccess(res, trip, 201);
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.post(
  '/valet/:id/verify',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  validateBody(verifyValetSchema),
  async (req, res, next) => {
    try {
      const trip = await cxService.verifyValetOtp({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        tripId: String(req.params.id),
        otp: req.body.otp,
      });
      sendSuccess(res, trip);
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.get(
  '/wallet/:customerId',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const wallet = await cxService.getWallet(req.auth!.branchId, String(req.params.customerId));
      sendSuccess(res, wallet);
    } catch (err) {
      next(err);
    }
  },
);

cxRouter.post(
  '/wallet/:customerId/adjust',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  validateBody(adjustWalletSchema),
  async (req, res, next) => {
    try {
      const wallet = await cxService.adjustWallet({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        customerId: String(req.params.customerId),
        ...req.body,
      });
      sendSuccess(res, wallet);
    } catch (err) {
      next(err);
    }
  },
);

// ---- Public / Tokenized Customer Status routes (/api/public/cx) ----

publicCxRouter.get('/eco', async (_req, res, next) => {
  try {
    const metrics = await cxService.getPublicEcoMetrics();
    sendSuccess(res, metrics);
  } catch (err) {
    next(err);
  }
});

publicCxRouter.get('/translations/:lang', (req, res) => {
  const lang = req.params.lang;
  const valid = lang === 'ml' || lang === 'hi' || lang === 'ta' ? lang : 'en';
  sendSuccess(res, { lang: valid, strings: cxService.getTranslations(valid) });
});

publicCxRouter.get('/lounge', (_req, res) => {
  sendSuccess(res, cxService.getLoungeComfortInfo());
});

publicCxRouter.get('/valet/:statusToken', async (req, res, next) => {
  try {
    const trip = await cxService.getPublicValetForOrder(String(req.params.statusToken));
    sendSuccess(res, { trip });
  } catch (err) {
    next(err);
  }
});

publicCxRouter.get('/celebration/:statusToken', async (req, res, next) => {
  try {
    const data = await cxService.getCustomerCelebration(String(req.params.statusToken));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

publicCxRouter.post('/rain-guarantee', validateBody(rainGuaranteeSchema), async (req, res, next) => {
  try {
    const data = await cxService.claimRainGuarantee(req.body);
    sendSuccess(res, data, 201);
  } catch (err) {
    next(err);
  }
});

publicCxRouter.post('/tip', validateBody(tipSchema), async (req, res, next) => {
  try {
    const tip = await cxService.submitTip(req.body);
    sendSuccess(res, tip, 201);
  } catch (err) {
    next(err);
  }
});
