import { Router } from 'express';
import {
  PERMISSIONS,
  assignOrderEmployeesSchema,
  deliverOrderSchema,
  quickCheckInOrderSchema,
  submitQualityCheckSchema,
  updateOrderStatusSchema,
} from '@sudsflow/shared';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { etaService } from './eta.service.js';
import { queueService } from './queue.service.js';
import { evidenceService } from './evidence.service.js';
import { careProfileService } from '../vehicles/care-profile.service.js';
import { ordersService } from './orders.service.js';

export const ordersRouter = Router();

ordersRouter.get(
  '/overview',
  authenticate,
  requirePermission(PERMISSIONS.DASHBOARD_OWNER_READ),
  async (req, res, next) => {
    try {
      const overview = await ordersService.getOverview(req.auth!.branchId);
      sendSuccess(res, overview);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/qc-checklist',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_QUALITY_CHECK),
  async (req, res, next) => {
    try {
      const items = await ordersService.getChecklistItems(req.auth!.branchId);
      sendSuccess(res, items);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/recommend-assignee',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_ASSIGN),
  async (req, res, next) => {
    try {
      const list = await ordersService.recommendAssignee(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/queue',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const items = await queueService.listStaffQueue(req.auth!.branchId);
      sendSuccess(res, items);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/queue/call-next',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const called = await queueService.callNext({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        bayNumber: typeof req.body?.bayNumber === 'string' ? req.body.bayNumber : undefined,
      });
      sendSuccess(res, called);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/queue/:id/action',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const updated = await queueService.applyAction({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        tokenId: String(req.params.id),
        action: req.body?.action,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/queue/:id/convert',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  async (req, res, next) => {
    try {
      const result = await queueService.convertToOrder({
        branchId: req.auth!.branchId,
        actorUserId: req.auth!.userId,
        tokenId: String(req.params.id),
        packageId: typeof req.body?.packageId === 'string' ? req.body.packageId : undefined,
      });
      sendSuccess(res, result, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/eta-accuracy',
  authenticate,
  requirePermission(PERMISSIONS.DASHBOARD_OWNER_READ),
  async (req, res, next) => {
    try {
      const report = await etaService.getAccuracyReport(req.auth!.branchId);
      sendSuccess(res, report);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/check-delays',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const sendWhatsapp = Boolean((req.body as { sendWhatsapp?: boolean } | undefined)?.sendWhatsapp);
      const result = await etaService.checkAndFlagDelays(
        req.auth!.branchId,
        req.auth!.userId,
        sendWhatsapp,
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const mine = req.query.mine === 'true' ? req.auth!.userId : undefined;
      const list = await ordersService.list(req.auth!.branchId, {
        status,
        search,
        assignedEmployeeUserId: mine,
      });
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/:id',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const order = await ordersService.getById(req.auth!.branchId, String(req.params.id));
      sendSuccess(res, order);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_CREATE),
  validateBody(quickCheckInOrderSchema),
  async (req, res, next) => {
    try {
      const order = await ordersService.quickCheckIn(
        req.auth!.branchId,
        req.auth!.userId,
        req.body,
      );
      sendSuccess(res, order, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.put(
  '/:id/status',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  validateBody(updateOrderStatusSchema),
  async (req, res, next) => {
    try {
      const canOverrideQc =
        req.auth!.roleSlug === 'owner' ||
        req.auth!.permissions.has(PERMISSIONS.ORDERS_READY_OVERRIDE);
      const updated = await ordersService.updateStatus(
        req.auth!.branchId,
        req.auth!.userId,
        canOverrideQc,
        String(req.params.id),
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/:id/care-profile',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const orderDetail = await ordersService.getById(
        req.auth!.branchId,
        String(req.params.id),
      );
      const profile = await careProfileService.getByVehicleId(
        req.auth!.branchId,
        orderDetail.vehicle.id,
      );
      const gate = await careProfileService.isOrderCriticalAcknowledged(
        req.auth!.branchId,
        orderDetail.id,
        orderDetail.vehicle.id,
      );
      sendSuccess(res, { profile, ...gate });
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/acknowledge-care',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const ack = await careProfileService.acknowledgeForOrder({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
      });
      sendSuccess(res, ack, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/:id/evidence',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const vault = await evidenceService.getOrderVault(
        req.auth!.branchId,
        String(req.params.id),
      );
      sendSuccess(res, vault);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/evidence',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const created = await evidenceService.captureEvidence({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
        stage: req.body?.stage === 'delivery' ? 'delivery' : 'checkin',
        angle: String(req.body?.angle ?? 'front'),
        mediaUrl: String(req.body?.mediaUrl ?? ''),
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/evidence/dispute',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const created = await evidenceService.addDisputeNote({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
        caseNotes: String(req.body?.caseNotes ?? ''),
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/assign',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_ASSIGN),
  validateBody(assignOrderEmployeesSchema),
  async (req, res, next) => {
    try {
      const updated = await ordersService.assignEmployees(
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

ordersRouter.get(
  '/:id/care-profile',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const orderDetail = await ordersService.getById(
        req.auth!.branchId,
        String(req.params.id),
      );
      const profile = await careProfileService.getByVehicleId(
        req.auth!.branchId,
        orderDetail.vehicle.id,
      );
      const gate = await careProfileService.isOrderCriticalAcknowledged(
        req.auth!.branchId,
        orderDetail.id,
        orderDetail.vehicle.id,
      );
      sendSuccess(res, { profile, ...gate });
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/acknowledge-care',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const ack = await careProfileService.acknowledgeForOrder({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
      });
      sendSuccess(res, ack, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/:id/evidence',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const vault = await evidenceService.getOrderVault(
        req.auth!.branchId,
        String(req.params.id),
      );
      sendSuccess(res, vault);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/evidence',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const created = await evidenceService.captureEvidence({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
        stage: req.body?.stage === 'delivery' ? 'delivery' : 'checkin',
        angle: String(req.body?.angle ?? 'front'),
        mediaUrl: String(req.body?.mediaUrl ?? ''),
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/evidence/dispute',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const created = await evidenceService.addDisputeNote({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
        caseNotes: String(req.body?.caseNotes ?? ''),
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/quality-check',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_QUALITY_CHECK),
  validateBody(submitQualityCheckSchema),
  async (req, res, next) => {
    try {
      const result = await ordersService.submitQualityCheck(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.id),
        req.body,
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/deliver',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_DELIVER),
  validateBody(deliverOrderSchema),
  async (req, res, next) => {
    try {
      const updated = await ordersService.deliver(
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

ordersRouter.get(
  '/:id/care-profile',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const orderDetail = await ordersService.getById(
        req.auth!.branchId,
        String(req.params.id),
      );
      const profile = await careProfileService.getByVehicleId(
        req.auth!.branchId,
        orderDetail.vehicle.id,
      );
      const gate = await careProfileService.isOrderCriticalAcknowledged(
        req.auth!.branchId,
        orderDetail.id,
        orderDetail.vehicle.id,
      );
      sendSuccess(res, { profile, ...gate });
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/acknowledge-care',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const ack = await careProfileService.acknowledgeForOrder({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
      });
      sendSuccess(res, ack, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.get(
  '/:id/evidence',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const vault = await evidenceService.getOrderVault(
        req.auth!.branchId,
        String(req.params.id),
      );
      sendSuccess(res, vault);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/evidence',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_UPDATE_STATUS),
  async (req, res, next) => {
    try {
      const created = await evidenceService.captureEvidence({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
        stage: req.body?.stage === 'delivery' ? 'delivery' : 'checkin',
        angle: String(req.body?.angle ?? 'front'),
        mediaUrl: String(req.body?.mediaUrl ?? ''),
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

ordersRouter.post(
  '/:id/evidence/dispute',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const created = await evidenceService.addDisputeNote({
        branchId: req.auth!.branchId,
        orderId: String(req.params.id),
        actorUserId: req.auth!.userId,
        caseNotes: String(req.body?.caseNotes ?? ''),
      });
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);
