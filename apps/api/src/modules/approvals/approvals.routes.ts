import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { AppError } from '../../utils/errors.js';
import { approvalsService, DEFAULT_APPROVAL_THRESHOLDS } from './approvals.service.js';

export const approvalsRouter = Router();

approvalsRouter.use(authenticate);

const createApprovalSchema = z.object({
  requestType: z.enum(['discount', 'price_override', 'void_order', 'refund']),
  entityType: z.enum(['order', 'invoice']),
  entityId: z.string().uuid(),
  amountPaise: z.number().int().min(0),
  discountPercent: z.number().int().min(0).max(100).optional(),
  reason: z.string().trim().min(3).max(500),
  expiresInHours: z.number().int().min(1).max(168).optional(),
});

const decideApprovalSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(500).optional(),
});

const reviewAlertSchema = z.object({
  note: z.string().trim().min(2).max(500),
});

approvalsRouter.get('/thresholds', (_req, res) => {
  sendSuccess(res, DEFAULT_APPROVAL_THRESHOLDS);
});

approvalsRouter.get('/', async (req, res, next) => {
  try {
    const canApprove =
      req.auth!.permissions.has(PERMISSIONS.FINANCE_APPROVE_REFUND) ||
      req.auth!.permissions.has(PERMISSIONS.AUDIT_VIEW);
    const items = await approvalsService.listRequests({
      branchId: req.auth!.branchId,
      userId: req.auth!.userId,
      canApprove,
    });
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

approvalsRouter.post('/', validateBody(createApprovalSchema), async (req, res, next) => {
  try {
    const created = await approvalsService.createRequest({
      branchId: req.auth!.branchId,
      requestedBy: req.auth!.userId,
      ...req.body,
    });
    sendSuccess(res, created, 201);
  } catch (err) {
    next(err);
  }
});

approvalsRouter.post(
  '/:id/decide',
  requirePermission(PERMISSIONS.FINANCE_APPROVE_REFUND),
  validateBody(decideApprovalSchema),
  async (req, res, next) => {
    try {
      const updated = await approvalsService.decideRequest({
        id: String(req.params.id),
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        decision: req.body.decision,
        note: req.body.note,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

// Owner-only Integrity Monitor
approvalsRouter.get(
  '/integrity-alerts',
  requirePermission(PERMISSIONS.AUDIT_VIEW),
  async (req, res, next) => {
    try {
      if (req.auth!.roleSlug !== 'owner') {
        throw new AppError(403, 'OWNER_ONLY', 'Integrity alerts are restricted to the owner.');
      }
      const alerts = await approvalsService.listIntegrityAlerts(req.auth!.branchId);
      sendSuccess(res, alerts);
    } catch (err) {
      next(err);
    }
  },
);

approvalsRouter.post(
  '/integrity-alerts/scan',
  requirePermission(PERMISSIONS.AUDIT_VIEW),
  async (req, res, next) => {
    try {
      if (req.auth!.roleSlug !== 'owner') {
        throw new AppError(403, 'OWNER_ONLY', 'Integrity scans are restricted to the owner.');
      }
      const created = await approvalsService.runIntegrityScan(
        req.auth!.branchId,
        req.auth!.userId,
      );
      sendSuccess(res, created);
    } catch (err) {
      next(err);
    }
  },
);

approvalsRouter.post(
  '/integrity-alerts/:id/review',
  requirePermission(PERMISSIONS.AUDIT_VIEW),
  validateBody(reviewAlertSchema),
  async (req, res, next) => {
    try {
      if (req.auth!.roleSlug !== 'owner') {
        throw new AppError(403, 'OWNER_ONLY', 'Reviewing integrity alerts is restricted to the owner.');
      }
      const updated = await approvalsService.reviewIntegrityAlert({
        id: String(req.params.id),
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        note: req.body.note,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
