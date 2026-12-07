import { and, desc, eq } from 'drizzle-orm';
import { ORDER_STATUS, ORDER_STATUS_LABELS, normalizePhoneE164, type OrderStatus } from '@sudsflow/shared';
import { env } from '../../config/env.js';
import { getDb } from '../../db/index.js';
import {
  businessSettings,
  customerConsents,
  customers,
  messageTemplates,
  serviceOrders,
  vehicles,
  whatsappLogs,
} from '../../db/schema/index.js';
import { emitBranchEvent } from '../../realtime/socket.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';
import { getActiveMessagingProvider } from './provider.js';

const DEFAULT_TEMPLATES = [
  {
    key: 'ready_for_pickup',
    category: 'utility',
    language: 'en',
    bodyTemplate:
      'Hello {{customerName}}! Your vehicle {{plate}} has been successfully washed and is now ready for pickup! Thank you for choosing {{businessName}}. Live status & bill: {{statusUrl}}',
  },
  {
    key: 'ready_for_pickup',
    category: 'utility',
    language: 'ml',
    bodyTemplate:
      'നമസ്കാരം {{customerName}}! നിങ്ങളുടെ വാഹനം {{plate}} കഴുകി വൃത്തിയാക്കി പിക്കപ്പിനായി തയ്യാറാണ്! {{businessName}}-നെ തിരഞ്ഞെടുത്തതിന് നന്ദി. സ്റ്റാറ്റസ് & ബിൽ: {{statusUrl}}',
  },
  {
    key: 'service_reminder_14d',
    category: 'marketing',
    language: 'en',
    bodyTemplate:
      'Hi {{customerName}}, it has been two weeks since your last wash for {{plate}} at {{businessName}}. Ready for another refreshing wash? Reply or visit us anytime!',
  },
  {
    key: 'service_reminder_21d',
    category: 'marketing',
    language: 'en',
    bodyTemplate:
      'We miss your {{plate}} at {{businessName}}! Enjoy 15% off your next studio wash this week.',
  },
];

function isQuietHoursIST(): boolean {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  return hour >= 21 || hour < 8;
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{{${k}}}`, v);
  }
  return out;
}

export class MessagingService {
  async ensureDefaultTemplates(branchId: string) {
    const db = getDb();
    const existing = await db
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.branchId, branchId));

    if (existing.length === 0) {
      for (const tpl of DEFAULT_TEMPLATES) {
        await db.insert(messageTemplates).values({ branchId, ...tpl }).onConflictDoNothing();
      }
      return db
        .select()
        .from(messageTemplates)
        .where(eq(messageTemplates.branchId, branchId));
    }
    return existing;
  }

  async updateTemplate(
    branchId: string,
    templateId: string,
    input: { bodyTemplate: string; isEnabled: boolean },
  ) {
    const db = getDb();
    const [updated] = await db
      .update(messageTemplates)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(messageTemplates.id, templateId), eq(messageTemplates.branchId, branchId)))
      .returning();
    if (!updated) throw Errors.notFound('Message Template');
    return updated;
  }

  async listLogs(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(whatsappLogs)
      .where(eq(whatsappLogs.branchId, branchId))
      .orderBy(desc(whatsappLogs.createdAt))
      .limit(100);
  }

  async sendMessage(params: {
    branchId: string;
    customerId?: string | null;
    orderId?: string | null;
    recipientPhone: string;
    messageType: string;
    category: 'utility' | 'marketing';
    body: string;
    idempotencyKey?: string;
    bypassQuietHours?: boolean;
  }) {
    const db = getDb();
    const phone = normalizePhoneE164(params.recipientPhone);

    if (params.idempotencyKey) {
      const [existing] = await db
        .select()
        .from(whatsappLogs)
        .where(eq(whatsappLogs.idempotencyKey, params.idempotencyKey))
        .limit(1);
      if (existing) {
        return existing;
      }
    }

    if (params.customerId) {
      const [consent] = await db
        .select()
        .from(customerConsents)
        .where(eq(customerConsents.customerId, params.customerId))
        .limit(1);

      if (consent) {
        if (params.category === 'utility' && !consent.transactionalWhatsapp) {
          throw Errors.validation('Customer opted out of transactional WhatsApp updates');
        }
        if (params.category === 'marketing' && !consent.marketingWhatsapp) {
          throw Errors.validation('Customer opted out of marketing WhatsApp messages');
        }
      }
    }

    if (params.category === 'marketing' && !params.bypassQuietHours && isQuietHoursIST()) {
      throw Errors.validation('Marketing messages are paused during quiet hours (9 PM – 8 AM IST)');
    }

    const provider = getActiveMessagingProvider();
    const [log] = await db
      .insert(whatsappLogs)
      .values({
        branchId: params.branchId,
        customerId: params.customerId ?? null,
        orderId: params.orderId ?? null,
        recipientPhone: phone,
        messageType: params.messageType,
        category: params.category,
        body: params.body,
        provider: provider.name,
        idempotencyKey: params.idempotencyKey ?? null,
        status: 'queued',
      })
      .returning();

    const result = await provider.sendText({ toPhone: phone, body: params.body });

    const [updatedLog] = await db
      .update(whatsappLogs)
      .set({
        status: result.accepted ? 'sent' : 'failed',
        providerMessageId: result.providerMessageId ?? null,
        failureReason: result.error ?? null,
        sentAt: result.accepted ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(whatsappLogs.id, log!.id))
      .returning();

    emitBranchEvent(params.branchId, 'whatsapp:log_updated', updatedLog);
    return updatedLog!;
  }

  async sendReadyForPickup(
    branchId: string,
    actorUserId: string,
    orderId: string,
    idempotencyKey?: string,
  ) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!order) throw Errors.notFound('Service Order');

    if (order.status !== ORDER_STATUS.READY_FOR_PICKUP) {
      throw Errors.validation('Order must be in Ready for Pickup status before notifying customer');
    }

    const [customer] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, order.customerId))
      .limit(1);
    const [vehicle] = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, order.vehicleId))
      .limit(1);
    const [settings] = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.branchId, branchId))
      .limit(1);

    if (!customer || !vehicle) throw Errors.notFound('Customer or Vehicle');

    const templates = await this.ensureDefaultTemplates(branchId);
    const tpl =
      templates.find(
        (t) => t.key === 'ready_for_pickup' && t.language === customer.preferredLanguage,
      ) ?? templates.find((t) => t.key === 'ready_for_pickup' && t.language === 'en');

    const statusUrl = `${env.WEB_URL}/status/${order.statusToken}`;
    const body = renderTemplate(
      tpl?.bodyTemplate ??
        'Hello {{customerName}}! Your vehicle {{plate}} is ready for pickup at {{businessName}}. Status: {{statusUrl}}',
      {
        customerName: customer.fullName.split(' ')[0] ?? customer.fullName,
        plate: vehicle.plateFormatted,
        businessName: settings?.businessName ?? 'ABC Car Wash',
        statusUrl,
      },
    );

    const log = await this.sendMessage({
      branchId,
      customerId: customer.id,
      orderId: order.id,
      recipientPhone: customer.whatsappNumber,
      messageType: 'ready_for_pickup',
      category: 'utility',
      body,
      idempotencyKey: idempotencyKey ?? `ready_${order.id}`,
    });

    await auditService.record({
      branchId,
      actorUserId,
      action: 'WHATSAPP_READY_SENT',
      entityType: 'whatsapp_log',
      entityId: log.id,
      afterState: { orderId: order.id, status: log.status },
    });

    return log;
  }

  async updateDeliveryStatusByProviderId(
    providerMessageId: string,
    status: 'delivered' | 'read' | 'failed',
    failureReason?: string,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(whatsappLogs)
      .where(eq(whatsappLogs.providerMessageId, providerMessageId))
      .limit(1);
    if (!existing) return null;

    const now = new Date();
    const [updated] = await db
      .update(whatsappLogs)
      .set({
        status,
        ...(status === 'delivered' ? { deliveredAt: now } : {}),
        ...(status === 'read' ? { readAt: now } : {}),
        ...(failureReason ? { failureReason } : {}),
        updatedAt: now,
      })
      .where(eq(whatsappLogs.id, existing.id))
      .returning();

    emitBranchEvent(existing.branchId, 'whatsapp:log_updated', updated);
    return updated!;
  }

  async handleIncomingText(fromPhone: string, text: string) {
    const db = getDb();
    const phone = normalizePhoneE164(fromPhone);
    const trimmed = text.trim().toUpperCase();

    const [customer] = await db
      .select()
      .from(customers)
      .where(eq(customers.phone, phone))
      .limit(1);
    if (!customer) return { handled: false };

    if (trimmed === 'STOP') {
      await db
        .update(customerConsents)
        .set({ marketingWhatsapp: false, marketingOptOutAt: new Date(), updatedAt: new Date() })
        .where(eq(customerConsents.customerId, customer.id));
      return { handled: true, action: 'opted_out' };
    }

    if (trimmed === 'START') {
      await db
        .update(customerConsents)
        .set({ marketingWhatsapp: true, marketingOptInAt: new Date(), updatedAt: new Date() })
        .where(eq(customerConsents.customerId, customer.id));
      return { handled: true, action: 'opted_in' };
    }

    if (trimmed === 'STATUS') {
      const [latestOrder] = await db
        .select()
        .from(serviceOrders)
        .where(eq(serviceOrders.customerId, customer.id))
        .orderBy(desc(serviceOrders.createdAt))
        .limit(1);
      if (latestOrder) {
        const label = ORDER_STATUS_LABELS[latestOrder.status as OrderStatus] ?? latestOrder.status;
        await this.sendMessage({
          branchId: customer.branchId,
          customerId: customer.id,
          orderId: latestOrder.id,
          recipientPhone: customer.whatsappNumber,
          messageType: 'status_reply',
          category: 'utility',
          body: `Order ${latestOrder.orderNumber} status: ${label}. Live link: ${env.WEB_URL}/status/${latestOrder.statusToken}`,
        });
      }
      return { handled: true, action: 'status_replied' };
    }

    return { handled: false };
  }

  async retryFailedMessage(branchId: string, logId: string) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(whatsappLogs)
      .where(and(eq(whatsappLogs.id, logId), eq(whatsappLogs.branchId, branchId)))
      .limit(1);

    if (!existing) throw Errors.notFound('WhatsApp message log');
    if (existing.status !== 'failed') {
      throw Errors.validation('Only failed WhatsApp messages can be retried');
    }

    return this.sendMessage({
      branchId,
      customerId: existing.customerId,
      orderId: existing.orderId,
      recipientPhone: existing.recipientPhone,
      messageType: existing.messageType,
      category: (existing.category === 'marketing' ? 'marketing' : 'utility') as 'utility' | 'marketing',
      body: existing.body,
      idempotencyKey: `retry_${existing.id}_${Date.now()}`,
      bypassQuietHours: existing.category !== 'marketing',
    });
  }
}

export const messagingService = new MessagingService();
