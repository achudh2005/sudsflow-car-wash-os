import { Router } from 'express';
import {
  PERMISSIONS,
  sendWhatsappSchema,
  updateMessageTemplateSchema,
} from '@sudsflow/shared';
import { env } from '../../config/env.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { messagingService } from './messaging.service.js';
import { conciergeService } from './concierge.service.js';
import { getActiveMessagingProvider } from './provider.js';
import { Errors } from '../../utils/errors.js';

export const whatsappRouter = Router();

whatsappRouter.get(
  '/status',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  (_req, res) => {
    const provider = getActiveMessagingProvider();
    sendSuccess(res, {
      provider: provider.name,
      isMockMode: provider.name === 'mock',
      configured: Boolean(
        env.WHATSAPP_CLOUD_PHONE_NUMBER_ID && env.WHATSAPP_CLOUD_ACCESS_TOKEN,
      ),
    });
  },
);

whatsappRouter.get(
  '/logs',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const logs = await messagingService.listLogs(req.auth!.branchId);
      sendSuccess(res, logs);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.post(
  '/logs/:id/retry',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const retried = await messagingService.retryFailedMessage(
        req.auth!.branchId,
        String(req.params.id),
      );
      sendSuccess(res, retried, 201);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.post(
  '/quick-reply/sign',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  (req, res) => {
    const { customerId, action } = req.body as {
      customerId: string;
      action: 'book_now' | 'remind_next_week' | 'stop_messages';
    };
    const token = messagingService.signQuickReplyPayload({
      branchId: req.auth!.branchId,
      customerId,
      action,
    });
    sendSuccess(res, { token });
  },
);

whatsappRouter.post(
  '/quick-reply',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const { token } = req.body as { token: string };
      const result = await messagingService.handleQuickReply(req.auth!.branchId, token);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.get(
  '/quick-reply-analytics',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const stats = await messagingService.getQuickReplyAnalytics(req.auth!.branchId);
      sendSuccess(res, stats);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.get(
  '/templates',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const list = await messagingService.ensureDefaultTemplates(req.auth!.branchId);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.put(
  '/templates/:id',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  validateBody(updateMessageTemplateSchema),
  async (req, res, next) => {
    try {
      const updated = await messagingService.updateTemplate(
        req.auth!.branchId,
        String(req.params.id),
        req.body,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.post(
  '/send',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  validateBody(sendWhatsappSchema),
  async (req, res, next) => {
    try {
      const log = await messagingService.sendMessage({
        branchId: req.auth!.branchId,
        ...req.body,
      });
      sendSuccess(res, log, 201);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.post(
  '/ready/:orderId',
  authenticate,
  requirePermission(PERMISSIONS.ORDERS_READY_PICKUP),
  async (req, res, next) => {
    try {
      const idempotencyKey =
        (req.headers['idempotency-key'] as string | undefined) ??
        (req.body?.idempotencyKey as string | undefined);
      const log = await messagingService.sendReadyForPickup(
        req.auth!.branchId,
        req.auth!.userId,
        String(req.params.orderId),
        idempotencyKey,
      );
      sendSuccess(res, log, 201);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.post(
  '/simulate-webhook',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const { providerMessageId, status, failureReason } = req.body as {
        providerMessageId: string;
        status: 'delivered' | 'read' | 'failed';
        failureReason?: string;
      };
      const updated = await messagingService.updateDeliveryStatusByProviderId(
        providerMessageId,
        status,
        failureReason,
      );
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

// Official Meta Webhook Verification & Events
whatsappRouter.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token && token === env.WHATSAPP_CLOUD_VERIFY_TOKEN) {
    res.status(200).send(String(challenge));
    return;
  }
  res.status(403).send('Forbidden');
});

whatsappRouter.post('/webhook', async (req, res, next) => {
  try {
    const provider = getActiveMessagingProvider();
    if (provider.name === 'cloud') {
      const ok = provider.verifyWebhookSignature(
        JSON.stringify(req.body),
        req.get('x-hub-signature-256'),
      );
      if (!ok) {
        throw Errors.unauthorized('Invalid webhook signature');
      }
    }

    const entries = req.body?.entry ?? [];
    for (const entry of entries) {
      for (const change of entry?.changes ?? []) {
        const val = change?.value;
        for (const st of val?.statuses ?? []) {
          if (st.id && (st.status === 'delivered' || st.status === 'read' || st.status === 'failed')) {
            await messagingService.updateDeliveryStatusByProviderId(st.id, st.status);
          }
        }
        for (const msg of val?.messages ?? []) {
          if (msg.from && msg.text?.body) {
            await messagingService.handleIncomingText(msg.from, msg.text.body);
          }
        }
      }
    }

    sendSuccess(res, { received: true });
  } catch (err) {
    next(err);
  }
});

whatsappRouter.post(
  '/concierge/simulate',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const phone = String(req.body?.phone ?? '+919847000001');
      const text = String(req.body?.text ?? 'hi');
      const language = req.body?.language === 'ml' ? 'ml' : req.body?.language === 'en' ? 'en' : undefined;
      const now = typeof req.body?.asOfIso === 'string' ? new Date(req.body.asOfIso) : undefined;
      const result = await conciergeService.handleInboundMessage({
        branchId: req.auth!.branchId,
        phone,
        text,
        language,
        now,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.post(
  '/concierge/handoff-reply',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const result = await conciergeService.recordHumanReply({
        branchId: req.auth!.branchId,
        sessionId: String(req.body?.sessionId ?? ''),
        message: String(req.body?.message ?? ''),
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  },
);

whatsappRouter.get(
  '/concierge/analytics',
  authenticate,
  requirePermission(PERMISSIONS.WHATSAPP_MANAGE),
  async (req, res, next) => {
    try {
      const analytics = await conciergeService.getAnalytics(req.auth!.branchId);
      sendSuccess(res, analytics);
    } catch (err) {
      next(err);
    }
  },
);
