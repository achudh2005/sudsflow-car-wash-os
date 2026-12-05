import { Router } from 'express';
import { PERMISSIONS } from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { sendSuccess } from '../../utils/response.js';
import { auditService } from './audit.service.js';

export const auditRouter = Router();

auditRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.AUDIT_READ),
  async (req, res, next) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const entityType =
        typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
      const logs = await auditService.list({
        branchId: req.auth!.branchId,
        limit: Number.isFinite(limit) ? limit : 50,
        entityType,
      });
      sendSuccess(res, logs);
    } catch (err) {
      next(err);
    }
  },
);
