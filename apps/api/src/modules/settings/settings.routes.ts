import { Router } from 'express';
import {
  PERMISSIONS,
  featureFlagsSchema,
  updateBusinessSettingsSchema,
} from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { settingsService } from './settings.service.js';

export const settingsRouter = Router();

settingsRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_READ),
  async (req, res, next) => {
    try {
      const settings = await settingsService.getByBranch(req.auth!.branchId);
      sendSuccess(res, settings);
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.get('/features', authenticate, async (req, res, next) => {
  try {
    const flags = await settingsService.getFeatureFlags(req.auth!.branchId);
    sendSuccess(res, flags);
  } catch (err) {
    next(err);
  }
});

settingsRouter.put(
  '/features',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(featureFlagsSchema.partial()),
  async (req, res, next) => {
    try {
      const updated = await settingsService.updateFeatureFlags(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.put(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(updateBusinessSettingsSchema),
  async (req, res, next) => {
    try {
      const updated = await settingsService.update(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.get('/features', authenticate, async (req, res, next) => {
  try {
    const flags = await settingsService.getFeatureFlags(req.auth!.branchId);
    sendSuccess(res, flags);
  } catch (err) {
    next(err);
  }
});

settingsRouter.put(
  '/features',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(featureFlagsSchema.partial()),
  async (req, res, next) => {
    try {
      const updated = await settingsService.updateFeatureFlags(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
