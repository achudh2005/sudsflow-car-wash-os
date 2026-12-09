import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { buildUpiUri, formatINRFromPaise } from '@sudsflow/shared';
import { env } from '../../config/env.js';
import { getDb } from '../../db/index.js';
import {
  businessSettings,
  customers,
  invoices,
  paymentLinks,
  payments,
} from '../../db/schema/index.js';
import { emitBranchEvent } from '../../realtime/socket.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';
import { messagingService } from '../messaging/messaging.service.js';

export class PaymentLinksService {
  private getWebhookSecret(): string {
    return process.env.RAZORPAY_WEBHOOK_SECRET || env.COOKIE_SECRET;
  }

  signWebhookPayload(rawBody: string): string {
    return crypto.createHmac('sha256', this.getWebhookSecret()).update(rawBody).digest('hex');
  }

  async createForInvoice(branchId: string, actorUserId: string, invoiceId: string) {
    const db = getDb();
    const [row] = await db
      .select({ invoice: invoices, customer: customers })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .where(and(eq(invoices.id, invoiceId), eq(invoices.branchId, branchId)))
      .limit(1);

    if (!row) throw Errors.notFound('Invoice');
    const duePaise = Math.max(0, row.invoice.totalPaise - row.invoice.paidPaise);
    if (duePaise <= 0) {
      throw Errors.validation('Invoice is already fully paid');
    }

    const [settings] = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.branchId, branchId))
      .limit(1);

    const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    const provider = hasRazorpay ? 'razorpay' : 'mock';
    const providerLinkId = `plink_${crypto.randomBytes(8).toString('hex')}`;
    const shortUrl = `${env.WEB_URL}/pay/${providerLinkId}`;

    const [created] = await db
      .insert(paymentLinks)
      .values({
        branchId,
        invoiceId: row.invoice.id,
        orderId: row.invoice.orderId,
        customerId: row.customer.id,
        provider,
        providerLinkId,
        shortUrl,
        amountPaise: duePaise,
        status: 'created',
      })
      .returning();

    const upiUri = settings?.upiId
      ? buildUpiUri({
          upiId: settings.upiId,
          payeeName: settings.businessName,
          amountPaise: duePaise,
          transactionNote: `Invoice ${row.invoice.invoiceNumber}`,
        })
      : null;

    await messagingService.sendMessage({
      branchId,
      customerId: row.customer.id,
      orderId: row.invoice.orderId,
      recipientPhone: row.customer.whatsappNumber,
      messageType: 'payment_link',
      category: 'utility',
      body: `Hi ${row.customer.fullName}, pay ${formatINRFromPaise(duePaise)} for invoice ${row.invoice.invoiceNumber} via UPI: ${shortUrl}`,
      idempotencyKey: `plink_${created!.id}`,
    });

    await auditService.record({
      branchId,
      actorUserId,
      action: 'PAYMENT_LINK_CREATED',
      entityType: 'payment_link',
      entityId: created!.id,
      afterState: { invoiceId, amountPaise: duePaise, provider },
    });

    return { link: created!, upiUri, isMockMode: !hasRazorpay };
  }

  async handleWebhook(params: {
    signature: string;
    rawBody: string;
    eventId: string;
    providerLinkId: string;
    status: 'paid' | 'expired' | 'failed';
    amountPaise?: number;
    feePaise?: number;
  }) {
    const expected = this.signWebhookPayload(params.rawBody);
    if (!params.signature || params.signature !== expected) {
      throw Errors.forbidden('Invalid Razorpay webhook signature');
    }

    const db = getDb();
    const [link] = await db
      .select()
      .from(paymentLinks)
      .where(eq(paymentLinks.providerLinkId, params.providerLinkId))
      .limit(1);

    if (!link) throw Errors.notFound('Payment link');

    // Replay & duplicate paid protection
    if (link.status === 'paid' || link.webhookEventId === params.eventId) {
      return { deduplicated: true, status: link.status };
    }

    if (params.status === 'expired' || params.status === 'failed') {
      await db
        .update(paymentLinks)
        .set({
          status: params.status,
          webhookEventId: params.eventId,
          updatedAt: new Date(),
        })
        .where(eq(paymentLinks.id, link.id));
      return { deduplicated: false, status: params.status };
    }

    const paidAmount = params.amountPaise ?? link.amountPaise;
    const feePaise = params.feePaise ?? 0;

    await db.transaction(async (tx) => {
      await tx.insert(payments).values({
        branchId: link.branchId,
        orderId: link.orderId,
        invoiceId: link.invoiceId,
        customerId: link.customerId,
        amountPaise: paidAmount,
        method: 'upi',
        paymentType: 'full',
        referenceNumber: params.eventId,
      });

      const [inv] = await tx
        .select()
        .from(invoices)
        .where(eq(invoices.id, link.invoiceId))
        .limit(1);
      if (inv) {
        const nextPaid = inv.paidPaise + paidAmount;
        const nextStatus = nextPaid >= inv.totalPaise ? 'paid' : 'partial';
        await tx
          .update(invoices)
          .set({ paidPaise: nextPaid, status: nextStatus, updatedAt: new Date() })
          .where(eq(invoices.id, inv.id));
      }

      await tx
        .update(paymentLinks)
        .set({
          status: 'paid',
          feePaise,
          webhookEventId: params.eventId,
          paidAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(paymentLinks.id, link.id));
    });

    emitBranchEvent(link.branchId, 'payment:received', {
      invoiceId: link.invoiceId,
      amountPaise: paidAmount,
    });

    return { deduplicated: false, status: 'paid', amountPaise: paidAmount };
  }

  async listAndReconcile(branchId: string) {
    const db = getDb();
    const rows = await db
      .select()
      .from(paymentLinks)
      .where(eq(paymentLinks.branchId, branchId))
      .orderBy(desc(paymentLinks.createdAt))
      .limit(100);

    return {
      links: rows,
      summary: {
        totalCreated: rows.length,
        paidCount: rows.filter((r) => r.status === 'paid').length,
        expiredCount: rows.filter((r) => r.status === 'expired').length,
        failedCount: rows.filter((r) => r.status === 'failed').length,
        totalCollectedPaise: rows
          .filter((r) => r.status === 'paid')
          .reduce((acc, r) => acc + r.amountPaise, 0),
        totalFeesPaise: rows
          .filter((r) => r.status === 'paid')
          .reduce((acc, r) => acc + r.feePaise, 0),
      },
    };
  }
}

export const paymentLinksService = new PaymentLinksService();
