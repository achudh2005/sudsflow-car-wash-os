import { and, count, desc, eq } from 'drizzle-orm';
import {
  buildUpiUri,
  computeAccountingSummary,
  computeGstSplitPaise,
  getIndianFinancialYear,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  businessSettings,
  cashDrawerSessions,
  customers,
  expenseCategories,
  expenses,
  invoiceItems,
  invoices,
  outboxEvents,
  payments,
  refunds,
  serviceOrders,
  servicePackages,
  vehicles,
} from '../../db/schema/index.js';
import { emitBranchEvent } from '../../realtime/socket.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export class FinanceService {
  async generateInvoiceForOrder(
    branchId: string,
    actorUserId: string,
    orderId: string,
    options: { applyGst: boolean; discountPaise: number },
  ) {
    const db = getDb();
    const [existingInv] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.branchId, branchId), eq(invoices.orderId, orderId)))
      .limit(1);
    if (existingInv) return existingInv;

    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.branchId, branchId), eq(serviceOrders.id, orderId)))
      .limit(1);
    if (!order) throw Errors.notFound('Service Order');

    const [pkg] = await db
      .select()
      .from(servicePackages)
      .where(eq(servicePackages.id, order.packageId))
      .limit(1);

    const subtotalPaise = order.subtotalPaise;
    const discountPaise = Math.min(options.discountPaise, subtotalPaise);
    const taxablePaise = Math.max(0, subtotalPaise - discountPaise);
    const gst = options.applyGst
      ? computeGstSplitPaise(taxablePaise, 18)
      : { cgstPaise: 0, sgstPaise: 0, totalTaxPaise: 0 };
    const totalPaise = taxablePaise + gst.totalTaxPaise;

    const fy = getIndianFinancialYear();
    const [invCount] = await db
      .select({ total: count() })
      .from(invoices)
      .where(and(eq(invoices.branchId, branchId), eq(invoices.financialYear, fy)));
    const invoiceNumber = `${fy}/${String(Number(invCount?.total ?? 0) + 1).padStart(4, '0')}`;

    // Reconcile any existing completed payments on this order
    const existingPayments = await db
      .select()
      .from(payments)
      .where(and(eq(payments.orderId, orderId), eq(payments.status, 'completed')));
    const paidPaise = existingPayments.reduce((sum, p) => sum + p.amountPaise, 0);
    const status = paidPaise >= totalPaise ? 'paid' : paidPaise > 0 ? 'partial' : 'unpaid';

    const [created] = await db
      .insert(invoices)
      .values({
        branchId,
        orderId,
        customerId: order.customerId,
        financialYear: fy,
        invoiceNumber,
        subtotalPaise,
        discountPaise,
        cgstPaise: gst.cgstPaise,
        sgstPaise: gst.sgstPaise,
        totalPaise,
        paidPaise,
        status,
      })
      .returning();

    await db.insert(invoiceItems).values({
      invoiceId: created!.id,
      description: pkg?.name ?? 'Car Wash Service',
      quantity: 1,
      unitPricePaise: subtotalPaise,
      totalPaise: subtotalPaise,
    });

    // Link unlinked payments on this order to the invoice
    for (const p of existingPayments) {
      if (!p.invoiceId) {
        await db.update(payments).set({ invoiceId: created!.id }).where(eq(payments.id, p.id));
      }
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'INVOICE_CREATED',
      entityType: 'invoice',
      entityId: created!.id,
      afterState: { invoiceNumber, totalPaise, status },
    });

    return created!;
  }

  async listInvoices(branchId: string) {
    const db = getDb();
    return db
      .select({
        invoice: invoices,
        customerName: customers.fullName,
        customerPhone: customers.phone,
        plateFormatted: vehicles.plateFormatted,
        orderNumber: serviceOrders.orderNumber,
      })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .innerJoin(serviceOrders, eq(invoices.orderId, serviceOrders.id))
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .where(eq(invoices.branchId, branchId))
      .orderBy(desc(invoices.issuedAt))
      .limit(100);
  }

  async getInvoiceDetail(branchId: string, invoiceId: string) {
    const db = getDb();
    const [row] = await db
      .select({
        invoice: invoices,
        customer: customers,
        order: serviceOrders,
        vehicle: vehicles,
      })
      .from(invoices)
      .innerJoin(customers, eq(invoices.customerId, customers.id))
      .innerJoin(serviceOrders, eq(invoices.orderId, serviceOrders.id))
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .where(and(eq(invoices.branchId, branchId), eq(invoices.id, invoiceId)))
      .limit(1);
    if (!row) throw Errors.notFound('Invoice');

    const items = await db
      .select()
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, invoiceId));
    const [settings] = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.branchId, branchId))
      .limit(1);

    const duePaise = Math.max(0, row.invoice.totalPaise - row.invoice.paidPaise);
    const upiUri =
      settings?.upiId && duePaise > 0
        ? buildUpiUri({
            upiId: settings.upiId,
            payeeName: settings.businessName,
            amountPaise: duePaise,
            transactionNote: row.invoice.invoiceNumber,
          })
        : null;

    return { ...row, items, settings, upiUri, duePaise };
  }

  async recordPayment(
    branchId: string,
    actorUserId: string,
    input: {
      orderId: string;
      invoiceId?: string;
      amountPaise: number;
      method: string;
      paymentType: 'full' | 'partial' | 'advance';
      referenceNumber?: string;
      idempotencyKey?: string;
    },
  ) {
    const db = getDb();

    if (input.idempotencyKey) {
      const [existingOutbox] = await db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (existingOutbox) return existingOutbox.payload;
    }

    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, input.orderId), eq(serviceOrders.branchId, branchId)))
      .limit(1);
    if (!order) throw Errors.notFound('Service Order');

    const [inv] = input.invoiceId
      ? await db
          .select()
          .from(invoices)
          .where(and(eq(invoices.id, input.invoiceId), eq(invoices.branchId, branchId)))
          .limit(1)
      : await db
          .select()
          .from(invoices)
          .where(and(eq(invoices.orderId, order.id), eq(invoices.branchId, branchId)))
          .limit(1);

    const [created] = await db
      .insert(payments)
      .values({
        branchId,
        orderId: order.id,
        invoiceId: inv?.id ?? null,
        customerId: order.customerId,
        amountPaise: input.amountPaise,
        method: input.method,
        paymentType: input.paymentType,
        referenceNumber: input.referenceNumber ?? null,
        status: 'completed',
        receivedByUserId: actorUserId,
      })
      .returning();

    if (inv) {
      const nextPaid = inv.paidPaise + input.amountPaise;
      const nextStatus = nextPaid >= inv.totalPaise ? 'paid' : nextPaid > 0 ? 'partial' : 'unpaid';
      await db
        .update(invoices)
        .set({ paidPaise: nextPaid, status: nextStatus, updatedAt: new Date() })
        .where(eq(invoices.id, inv.id));
    }

    if (input.paymentType !== 'advance') {
      const [cust] = await db
        .select()
        .from(customers)
        .where(eq(customers.id, order.customerId))
        .limit(1);
      if (cust) {
        await db
          .update(customers)
          .set({
            totalSpentPaise: cust.totalSpentPaise + input.amountPaise,
            updatedAt: new Date(),
          })
          .where(eq(customers.id, cust.id));
      }
    }

    if (input.idempotencyKey) {
      await db.insert(outboxEvents).values({
        branchId,
        idempotencyKey: input.idempotencyKey,
        eventType: 'payment:recorded',
        payload: created!,
      });
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'PAYMENT_RECORDED',
      entityType: 'payment',
      entityId: created!.id,
      afterState: { amountPaise: input.amountPaise, method: input.method },
    });

    emitBranchEvent(branchId, 'payment:recorded', created, 'owner');
    return created!;
  }

  async listPayments(branchId: string) {
    const db = getDb();
    return db
      .select({
        payment: payments,
        customerName: customers.fullName,
        orderNumber: serviceOrders.orderNumber,
      })
      .from(payments)
      .innerJoin(customers, eq(payments.customerId, customers.id))
      .innerJoin(serviceOrders, eq(payments.orderId, serviceOrders.id))
      .where(eq(payments.branchId, branchId))
      .orderBy(desc(payments.paidAt))
      .limit(100);
  }

  async refundPayment(
    branchId: string,
    actorUserId: string,
    paymentId: string,
    input: { amountPaise: number; reason: string },
  ) {
    const db = getDb();
    const [pay] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.branchId, branchId)))
      .limit(1);
    if (!pay) throw Errors.notFound('Payment');
    if (input.amountPaise > pay.amountPaise) {
      throw Errors.validation('Refund amount cannot exceed original payment amount');
    }

    const [refund] = await db
      .insert(refunds)
      .values({
        branchId,
        paymentId,
        amountPaise: input.amountPaise,
        reason: input.reason,
        approvedByUserId: actorUserId,
      })
      .returning();

    if (pay.invoiceId) {
      const [inv] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, pay.invoiceId))
        .limit(1);
      if (inv) {
        const nextPaid = Math.max(0, inv.paidPaise - input.amountPaise);
        const nextStatus = nextPaid >= inv.totalPaise ? 'paid' : nextPaid > 0 ? 'partial' : 'unpaid';
        await db
          .update(invoices)
          .set({ paidPaise: nextPaid, status: nextStatus, updatedAt: new Date() })
          .where(eq(invoices.id, inv.id));
      }
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'PAYMENT_REFUNDED',
      entityType: 'refund',
      entityId: refund!.id,
      afterState: { paymentId, amountPaise: input.amountPaise, reason: input.reason },
    });

    return refund!;
  }

  async createExpense(
    branchId: string,
    actorUserId: string,
    input: {
      categoryName: string;
      isDirectCost: boolean;
      amountPaise: number;
      description: string;
      expenseDate: string;
      paymentMethod: string;
      vendor?: string;
      isRecurring: boolean;
    },
  ) {
    const db = getDb();
    let [cat] = await db
      .select()
      .from(expenseCategories)
      .where(
        and(eq(expenseCategories.branchId, branchId), eq(expenseCategories.name, input.categoryName)),
      )
      .limit(1);

    if (!cat) {
      const [createdCat] = await db
        .insert(expenseCategories)
        .values({
          branchId,
          name: input.categoryName,
          isDirectCost: input.isDirectCost,
        })
        .returning();
      cat = createdCat!;
    }

    const [created] = await db
      .insert(expenses)
      .values({
        branchId,
        categoryId: cat.id,
        amountPaise: input.amountPaise,
        description: input.description,
        expenseDate: input.expenseDate,
        paymentMethod: input.paymentMethod,
        vendor: input.vendor ?? null,
        isRecurring: input.isRecurring,
        createdByUserId: actorUserId,
      })
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'EXPENSE_CREATED',
      entityType: 'expense',
      entityId: created!.id,
      afterState: { amountPaise: input.amountPaise, category: cat.name },
    });

    return created!;
  }

  async listExpenses(branchId: string) {
    const db = getDb();
    return db
      .select({
        expense: expenses,
        categoryName: expenseCategories.name,
        isDirectCost: expenseCategories.isDirectCost,
      })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
      .where(eq(expenses.branchId, branchId))
      .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
      .limit(100);
  }

  async getFinancialSummary(branchId: string) {
    const db = getDb();
    const invRows = await db.select().from(invoices).where(eq(invoices.branchId, branchId));
    const payRows = await db.select().from(payments).where(eq(payments.branchId, branchId));
    const refRows = await db.select().from(refunds).where(eq(refunds.branchId, branchId));
    const expRows = await db
      .select({
        amountPaise: expenses.amountPaise,
        isDirectCost: expenseCategories.isDirectCost,
      })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
      .where(eq(expenses.branchId, branchId));

    return computeAccountingSummary({
      invoices: invRows,
      payments: payRows,
      refunds: refRows,
      expenses: expRows,
    });
  }

  async openCashDrawer(branchId: string, userId: string, openingFloatPaise: number) {
    const db = getDb();
    const [session] = await db
      .insert(cashDrawerSessions)
      .values({
        branchId,
        openedByUserId: userId,
        openingFloatPaise,
        status: 'open',
      })
      .returning();
    return session!;
  }

  async closeCashDrawer(
    branchId: string,
    userId: string,
    sessionId: string,
    countedCashPaise: number,
  ) {
    const db = getDb();
    const [session] = await db
      .select()
      .from(cashDrawerSessions)
      .where(and(eq(cashDrawerSessions.id, sessionId), eq(cashDrawerSessions.branchId, branchId)))
      .limit(1);
    if (!session) throw Errors.notFound('Cash Drawer Session');

    const expectedCashPaise = session.openingFloatPaise;
    const variancePaise = countedCashPaise - expectedCashPaise;
    const [updated] = await db
      .update(cashDrawerSessions)
      .set({
        closedByUserId: userId,
        expectedCashPaise,
        countedCashPaise,
        variancePaise,
        status: 'closed',
        closedAt: new Date(),
      })
      .where(eq(cashDrawerSessions.id, sessionId))
      .returning();
    return updated!;
  }
}

export const financeService = new FinanceService();
