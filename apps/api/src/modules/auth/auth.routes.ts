import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePasswordSchema,
  forgotPasswordRequestSchema,
  forgotPasswordResetSchema,
  loginSchema,
  totpVerifySchema,
} from '@sudsflow/shared';
import { env } from '../../config/env.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { authService } from './auth.service.js';
import { stationsService } from './stations.service.js';
import { PERMISSIONS } from '@sudsflow/shared';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'sudsflow_refresh';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 100 : 20,
  standardHeaders: true,
  legacyHeaders: false,
});

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

authRouter.post('/login', loginLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const result = await authService.login(req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    setRefreshCookie(res, result.refreshToken);
    sendSuccess(res, { accessToken: result.accessToken, user: result.user });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await authService.refresh(token ?? '');
    setRefreshCookie(res, result.refreshToken);
    sendSuccess(res, { accessToken: result.accessToken, user: result.user });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, async (req, res, next) => {
  try {
    await authService.logout(
      req.auth!.userId,
      req.auth!.sessionId,
      req.auth!.branchId,
      req.auth!.roleSlug,
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await authService.me(req.auth!.userId);
    sendSuccess(res, user);
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  async (req, res, next) => {
    try {
      await authService.changePassword(req.auth!.userId, req.auth!.sessionId, req.body);
      sendSuccess(res, { changed: true });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.get('/sessions', authenticate, async (req, res, next) => {
  try {
    const sessions = await authService.listSessions(req.auth!.userId, req.auth!.sessionId);
    sendSuccess(res, sessions);
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/sessions/:id', authenticate, async (req, res, next) => {
  try {
    await authService.revokeSession(req.auth!.userId, String(req.params.id));
    sendSuccess(res, { revoked: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/2fa/setup',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req, res, next) => {
    try {
      const setup = await authService.setupTotp(req.auth!.userId);
      sendSuccess(res, setup);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/2fa/enable',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(totpVerifySchema),
  async (req, res, next) => {
    try {
      await authService.enableTotp(req.auth!.userId, req.body.code);
      sendSuccess(res, { totpEnabled: true });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/2fa/disable',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(totpVerifySchema),
  async (req, res, next) => {
    try {
      await authService.disableTotp(req.auth!.userId, req.body.code);
      sendSuccess(res, { totpEnabled: false });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/forgot-password',
  loginLimiter,
  validateBody(forgotPasswordRequestSchema),
  async (req, res, next) => {
    try {
      const resData = await authService.requestPasswordReset(
        req.body.identifier,
        req.body.channel,
      );
      sendSuccess(res, resData);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/reset-password',
  loginLimiter,
  validateBody(forgotPasswordResetSchema),
  async (req, res, next) => {
    try {
      await authService.confirmPasswordReset(
        req.body.identifier,
        req.body.otp,
        req.body.newPassword,
      );
      sendSuccess(res, { reset: true });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.get(
  '/stations',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req, res, next) => {
    try {
      const list = await stationsService.listStations(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/stations',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req, res, next) => {
    try {
      const created = await stationsService.registerStation({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        name: String(req.body?.name ?? 'Counter Tablet'),
        autoLockSeconds: Number(req.body?.autoLockSeconds ?? 60),
        autoClockIn: Boolean(req.body?.autoClockIn),
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.put(
  '/stations/:stationId',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req, res, next) => {
    try {
      const updated = await stationsService.setStationLockOrRevoke({
        branchId: req.auth!.branchId,
        stationId: String(req.params.stationId),
        actorUserId: req.auth!.userId,
        isLocked: typeof req.body?.isLocked === 'boolean' ? req.body.isLocked : undefined,
        isRevoked: typeof req.body?.isRevoked === 'boolean' ? req.body.isRevoked : undefined,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/stations/pins',
  authenticate,
  async (req, res, next) => {
    try {
      const targetUserId =
        req.auth!.roleSlug === 'owner' && typeof req.body?.userId === 'string'
          ? req.body.userId
          : req.auth!.userId;
      const result = await stationsService.setStaffPin({
        branchId: req.auth!.branchId,
        userId: targetUserId,
        actorUserId: req.auth!.userId,
        pin: String(req.body?.pin ?? ''),
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/stations/pins/:userId/reset',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req, res, next) => {
    try {
      const result = await stationsService.resetStaffPinLock({
        branchId: req.auth!.branchId,
        userId: String(req.params.userId),
        actorUserId: req.auth!.userId,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/stations/:stationId/switch-pin',
  authenticate,
  async (req, res, next) => {
    try {
      const result = await stationsService.switchByPin({
        stationId: String(req.params.stationId),
        branchId: req.auth!.branchId,
        pin: String(req.body?.pin ?? ''),
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);
