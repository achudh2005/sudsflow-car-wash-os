import { Router } from 'express';
import { z } from 'zod';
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
import { checklistsService } from './checklists.service.js';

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

const createTemplateSchema = z.object({
  shiftType: z.enum(['opening', 'closing']),
  title: z.string().trim().min(2).max(120),
  dueTime: z.string().regex(/^\d{2}:\d{2}$/).default('09:00'),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        photoRequired: z.boolean().default(false),
      }),
    )
    .min(1),
});

const submitChecklistSchema = z.object({
  templateId: z.string().uuid(),
  submissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  results: z
    .array(
      z.object({
        itemId: z.string().min(1),
        label: z.string().min(1),
        status: z.enum(['ok', 'problem']),
        photoUrl: z.string().nullable().optional(),
        note: z.string().nullable().optional(),
      }),
    )
    .min(1),
});

attendanceRouter.get('/checklists/today', authenticate, async (req, res, next) => {
  try {
    const dateStr =
      typeof req.query.date === 'string' ? req.query.date : new Date().toISOString().slice(0, 10);
    const data = await checklistsService.getTodayStatus(req.auth!.branchId, dateStr);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

attendanceRouter.post(
  '/checklists/templates',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_MANAGE),
  validateBody(createTemplateSchema),
  async (req, res, next) => {
    try {
      const created = await checklistsService.createTemplate({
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

attendanceRouter.post(
  '/checklists/submit',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_SELF),
  validateBody(submitChecklistSchema),
  async (req, res, next) => {
    try {
      const created = await checklistsService.submitChecklist({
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

attendanceRouter.post(
  '/checklists/:id/review',
  authenticate,
  requirePermission(PERMISSIONS.ATTENDANCE_MANAGE),
  async (req, res, next) => {
    try {
      const updated = await checklistsService.reviewSubmission({
        branchId: req.auth!.branchId,
        submissionId: String(req.params.id),
        actorUserId: req.auth!.userId,
        status: req.body?.status === 'flagged' ? 'flagged' : 'approved',
        comment: String(req.body?.comment ?? 'Reviewed'),
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
