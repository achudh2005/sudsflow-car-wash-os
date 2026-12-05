import { and, eq, gte, lte } from 'drizzle-orm';
import { ORDER_STATUS, computeAccountingSummary } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  attendance,
  complaints,
  customers,
  employees,
  expenseCategories,
  expenses,
  inventoryItems,
  invoices,
  payments,
  refunds,
  serviceOrders,
  servicePackages,
  whatsappLogs,
} from '../../db/schema/index.js';

export class ReportsService {
  async getAnalytics(branchId: string, fromDate?: string, toDate?: string) {
    const db = getDb();
    const start = fromDate ? new Date(`${fromDate}T00:00:00+05:30`) : new Date(Date.now() - 30 * 86400_000);
    const end = toDate ? new Date(`${toDate}T23:59:59+05:30`) : new Date();

    const orders = await db
      .select()
      .from(serviceOrders)
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          gte(serviceOrders.createdAt, start),
          lte(serviceOrders.createdAt, end),
        ),
      );

    const pkgs = await db.select().from(servicePackages).where(eq(servicePackages.branchId, branchId));
    const pkgMap = new Map(pkgs.map((p) => [p.id, p.name]));

    const payRows = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.branchId, branchId),
          gte(payments.paidAt, start),
          lte(payments.paidAt, end),
        ),
      );

    const expRows = await db
      .select({
        amountPaise: expenses.amountPaise,
        expenseDate: expenses.expenseDate,
        isDirectCost: expenseCategories.isDirectCost,
      })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
      .where(eq(expenses.branchId, branchId));

    // Group daily revenue & vehicles
    const dailyMap = new Map<string, { date: string; vehicles: number; revenuePaise: number; expensePaise: number }>();
    for (const o of orders) {
      const day = o.createdAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(day) ?? { date: day, vehicles: 0, revenuePaise: 0, expensePaise: 0 };
      entry.vehicles += 1;
      dailyMap.set(day, entry);
    }
    for (const p of payRows) {
      if (p.status !== 'completed') continue;
      const day = p.paidAt.toISOString().slice(0, 10);
      const entry = dailyMap.get(day) ?? { date: day, vehicles: 0, revenuePaise: 0, expensePaise: 0 };
      entry.revenuePaise += p.amountPaise;
      dailyMap.set(day, entry);
    }
    for (const e of expRows) {
      const entry = dailyMap.get(e.expenseDate);
      if (entry) entry.expensePaise += e.amountPaise;
    }

    const popularMap = new Map<string, { name: string; count: number; revenuePaise: number }>();
    for (const o of orders) {
      const name = pkgMap.get(o.packageId) ?? 'Package';
      const item = popularMap.get(o.packageId) ?? { name, count: 0, revenuePaise: 0 };
      item.count += 1;
      item.revenuePaise += o.totalPaise;
      popularMap.set(o.packageId, item);
    }

    return {
      period: { from: start.toISOString(), to: end.toISOString() },
      totalOrders: orders.length,
      dailySeries: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      popularPackages: Array.from(popularMap.values()).sort((a, b) => b.count - a.count),
    };
  }

  async getDailyBusinessReport(branchId: string, dateStr?: string) {
    const db = getDb();
    const targetDate =
      dateStr ||
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const dayStart = new Date(`${targetDate}T00:00:00+05:30`);
    const dayEnd = new Date(`${targetDate}T23:59:59+05:30`);

    const dayOrders = await db
      .select()
      .from(serviceOrders)
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          gte(serviceOrders.createdAt, dayStart),
          lte(serviceOrders.createdAt, dayEnd),
        ),
      );

    const invRows = await db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.branchId, branchId),
          gte(invoices.issuedAt, dayStart),
          lte(invoices.issuedAt, dayEnd),
        ),
      );

    const payRows = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.branchId, branchId),
          gte(payments.paidAt, dayStart),
          lte(payments.paidAt, dayEnd),
        ),
      );

    const refRows = await db
      .select()
      .from(refunds)
      .where(
        and(
          eq(refunds.branchId, branchId),
          gte(refunds.refundedAt, dayStart),
          lte(refunds.refundedAt, dayEnd),
        ),
      );

    const expRows = await db
      .select({
        amountPaise: expenses.amountPaise,
        isDirectCost: expenseCategories.isDirectCost,
      })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
      .where(and(eq(expenses.branchId, branchId), eq(expenses.expenseDate, targetDate)));

    const accounting = computeAccountingSummary({
      invoices: invRows,
      payments: payRows,
      refunds: refRows,
      expenses: expRows,
    });

    const paymentBreakdown: Record<string, number> = {};
    for (const p of payRows) {
      if (p.status !== 'completed') continue;
      paymentBreakdown[p.method] = (paymentBreakdown[p.method] ?? 0) + p.amountPaise;
    }

    const attRows = await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.branchId, branchId), eq(attendance.workDate, targetDate)));
    const empRows = await db
      .select()
      .from(employees)
      .where(and(eq(employees.branchId, branchId), eq(employees.isActive, true)));

    const lowStock = (
      await db.select().from(inventoryItems).where(eq(inventoryItems.branchId, branchId))
    ).filter((i) => i.currentStock <= i.minStock);

    const openComplaints = await db
      .select()
      .from(complaints)
      .where(and(eq(complaints.branchId, branchId), eq(complaints.status, 'open')));

    const failedWhatsapp = await db
      .select()
      .from(whatsappLogs)
      .where(
        and(
          eq(whatsappLogs.branchId, branchId),
          eq(whatsappLogs.status, 'failed'),
          gte(whatsappLogs.createdAt, dayStart),
        ),
      );

    const newCustomersToday = await db
      .select()
      .from(customers)
      .where(
        and(
          eq(customers.branchId, branchId),
          gte(customers.createdAt, dayStart),
          lte(customers.createdAt, dayEnd),
        ),
      );

    return {
      date: targetDate,
      vehicles: {
        received: dayOrders.length,
        completed: dayOrders.filter(
          (o) =>
            o.status === ORDER_STATUS.DELIVERED ||
            o.status === ORDER_STATUS.READY_FOR_PICKUP,
        ).length,
        pending: dayOrders.filter(
          (o) =>
            o.status !== ORDER_STATUS.DELIVERED && o.status !== ORDER_STATUS.CANCELLED,
        ).length,
      },
      accounting,
      paymentBreakdown,
      attendance: {
        present: attRows.length,
        totalActive: empRows.length,
      },
      newCustomersCount: newCustomersToday.length,
      alerts: {
        lowStockCount: lowStock.length,
        lowStockItems: lowStock.map((i) => i.name),
        openComplaintsCount: openComplaints.length,
        failedWhatsappCount: failedWhatsapp.length,
      },
    };
  }
}

export const reportsService = new ReportsService();
