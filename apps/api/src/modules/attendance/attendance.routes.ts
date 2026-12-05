import { Router } from 'express';
import {
  PERMISSIONS,
  correctAttendanceSchema,
  createLeaveRequestSchema,
  reviewLeaveRequestSchema,
} from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { attendanceService } from './attendance.service.js';

export const attendanceRouter = Router();

attendanceRouter.post(
  '/check-in',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  async (req, res, next) => {
    try {
      const record = await attendanceService.checkIn(req.auth!.branchId, req.auth!.userId);
      sendSuccess(res, record, 201);
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.post(
  '/check-out',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  async (req, res, next) => {
    try {
      const breakMinutes = Number(req.body?.breakMinutes ?? 0) || 0;
      const record = await attendanceService.checkOut(
        req.auth!.branchId,
        req.auth!.userId,
        breakMinutes,
      );
      sendSuccess(res, record);
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.get(
  '/me',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  async (req, res, next) => {
    try {
      const data = await attendanceService.myHistory(req.auth!.branchId, req.auth!.userId);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_MANAGE),
  async (req, res, next) => {
    try {
      const workDate = typeof req.query.date === 'string' ? req.query.date : undefined;
      const data = await attendanceService.listBranchAttendance(req.auth!.branchId, workDate);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.put(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_MANAGE),
  validateBody(correctAttendanceSchema),
  async (req, res, next) => {
    try {
      const updated = await attendanceService.correctRecord(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.post(
  '/leaves',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  validateBody(createLeaveRequestSchema),
  async (req, res, next) => {
    try {
      const leave = await attendanceService.requestLeave(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, leave, 201);
    } catch (err) {
      next(err);
    }
  },
);

attendanceRouter.put(
  '/leaves/:id',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_MANAGE),
  validateBody(reviewLeaveRequestSchema),
  async (req, res, next) => {
    try {
      const updated = await attendanceService.reviewLeave(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        req.body.status,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
