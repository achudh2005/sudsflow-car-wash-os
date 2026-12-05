import { Router } from 'express';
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
