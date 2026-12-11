import { Router } from 'express';
import { z } from 'zod';
import {
  PERMISSIONS,
  createExpenseSchema,
  createInvoiceSchema,
  recordPaymentSchema,
  refundPaymentSchema,
} from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { financeService } from './finance.service.js';
import { paymentLinksService } from './payment-links.service.js';
import { utilitiesService } from './utilities.service.js';

export const financeRouter = Router();

// Invoices
financeRouter.get(
  '/invoices',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_READ),
  async (req, res, next) => {
    try {
      const list = await financeService.listInvoices(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.get(
  '/invoices/:id',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_READ),
  async (req, res, next) => {
    try {
      const detail = await financeService.getInvoiceDetail(
        req.auth!.branchId,
        String(req.params.id),
      );
      sendSuccess(res, detail);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post(
  '/invoices/order/:orderId',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  validateBody(createInvoiceSchema),
  async (req, res, next) => {
    try {
      const inv = await financeService.generateInvoiceForOrder(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.orderId),
        req.body,
      );
      sendSuccess(res, inv, 201);
    } catch (err) {
      next(err);
    }
  },
);

// Payments & Refunds
financeRouter.get(
  '/payments',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_READ),
  async (req, res, next) => {
    try {
      const list = await financeService.listPayments(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post(
  '/payments',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  validateBody(recordPaymentSchema),
  async (req, res, next) => {
    try {
      const payment = await financeService.recordPayment(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, payment, 201);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post(
  '/payments/:id/refund',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_REFUND),
  validateBody(refundPaymentSchema),
  async (req, res, next) => {
    try {
      const refund = await financeService.refundPayment(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        req.body,
      );
      sendSuccess(res, refund, 201);
    } catch (err) {
      next(err);
    }
  },
);

// Expenses
financeRouter.get(
  '/expenses',
  authenticate,
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  async (req, res, next) => {
    try {
      const list = await financeService.listExpenses(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post(
  '/expenses',
  authenticate,
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validateBody(createExpenseSchema),
  async (req, res, next) => {
    try {
      const exp = await financeService.createExpense(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, exp, 201);
    } catch (err) {
      next(err);
    }
  },
);

// Owner P&L / Financial Summary
financeRouter.get(
  '/financial/summary',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (req, res, next) => {
    try {
      const summary = await financeService.getFinancialSummary(req.auth!.branchId);
      sendSuccess(res, summary);
    } catch (err) {
      next(err);
    }
  },
);

// Cash Drawer
financeRouter.post(
  '/cash-drawer/open',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  async (req, res, next) => {
    try {
      const session = await financeService.openCashDrawer(
        req.auth!.branchId,
        req.auth!.userId,
        Number(req.body?.openingFloatPaise ?? 0),
      );
      sendSuccess(res, session, 201);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post(
  '/cash-drawer/:id/close',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  async (req, res, next) => {
    try {
      const session = await financeService.closeCashDrawer(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        Number(req.body?.countedCashPaise ?? 0),
      );
      sendSuccess(res, session);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.get(
  '/payment-links',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (req, res, next) => {
    try {
      const data = await paymentLinksService.listAndReconcile(req.auth!.branchId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post(
  '/payment-links/invoice/:invoiceId',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  async (req, res, next) => {
    try {
      const data = await paymentLinksService.createForInvoice(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.invoiceId),
      );
      sendSuccess(res, data, 201);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post('/payment-links/webhook', async (req, res, next) => {
  try {
    const signature = String(req.get('x-razorpay-signature') ?? '');
    const rawBody = JSON.stringify(req.body ?? {});
    const { eventId, providerLinkId, status, amountPaise, feePaise } = req.body as {
      eventId: string;
      providerLinkId: string;
      status: 'paid' | 'expired' | 'failed';
      amountPaise?: number;
      feePaise?: number;
    };
    const result = await paymentLinksService.handleWebhook({
      signature,
      rawBody,
      eventId,
      providerLinkId,
      status,
      amountPaise,
      feePaise,
    });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

financeRouter.post(
  '/payment-links/:providerLinkId/simulate-paid',
  authenticate,
  requirePermission(PERMISSIONS.PAYMENTS_RECORD),
  async (req, res, next) => {
    try {
      const payload = {
        eventId: `sim_evt_${Date.now()}`,
        providerLinkId: String(req.params.providerLinkId),
        status: 'paid' as const,
      };
      const rawBody = JSON.stringify(payload);
      const signature = paymentLinksService.signWebhookPayload(rawBody);
      const result = await paymentLinksService.handleWebhook({
        ...payload,
        signature,
        rawBody,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

const recordUtilitySchema = z.object({
  readingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  readingType: z.enum(['water_meter', 'water_tanker', 'electricity_meter']),
  meterValue: z.number().int().min(0).nullable().optional(),
  tankerLitres: z.number().int().min(0).optional(),
  unitRatePaise: z.number().int().min(0).default(0),
  totalCostPaise: z.number().int().min(0).optional(),
  photoUrl: z.string().optional(),
  notes: z.string().max(400).optional(),
});

financeRouter.get(
  '/utilities/analytics',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (req, res, next) => {
    try {
      const benchmark = Number(req.query.benchmarkLitres ?? 140);
      const data = await utilitiesService.getAnalytics(
        req.auth!.branchId,
        Number.isFinite(benchmark) ? benchmark : 140,
      );
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

financeRouter.post(
  '/utilities/readings',
  authenticate,
  requirePermission(PERMISSIONS.EXPENSES_MANAGE),
  validateBody(recordUtilitySchema),
  async (req, res, next) => {
    try {
      const created = await utilitiesService.recordReading({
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
