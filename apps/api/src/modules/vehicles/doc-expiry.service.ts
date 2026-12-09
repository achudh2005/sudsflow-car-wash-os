import { and, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  customerConsents,
  customers,
  docExpiryReminders,
  notifications,
  vehicles,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { AppError } from '../../utils/errors.js';

export type DocType = 'insurance' | 'puc' | 'service' | 'fitness';

export interface DocDatesUpdate {
  insuranceExpiry?: string | null;
  pucExpiry?: string | null;
  serviceDueDate?: string | null;
  fitnessExpiry?: string | null;
}

const REMINDER_WINDOWS = [30, 7, 1] as const;

function daysBetween(fromDateStr: string, toDateStr: string): number {
  const from = new Date(`${fromDateStr}T00:00:00Z`).getTime();
  const to = new Date(`${toDateStr}T00:00:00Z`).getTime();
  return Math.round((to - from) / (24 * 3600 * 1000));
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export const docExpiryService = {
  async updateDocumentDates(input: {
    vehicleId: string;
    branchId: string;
    actorUserId?: string;
    dates: DocDatesUpdate;
  }) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, input.vehicleId), eq(vehicles.branchId, input.branchId)))
      .limit(1);

    if (!existing) {
      throw new AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found.');
    }

    const patch: Record<string, string | null | Date> = { updatedAt: new Date() };
    const updatedTypes: DocType[] = [];

    if (input.dates.insuranceExpiry !== undefined) {
      patch.insuranceExpiry = input.dates.insuranceExpiry;
      updatedTypes.push('insurance');
    }
    if (input.dates.pucExpiry !== undefined) {
      patch.pucExpiry = input.dates.pucExpiry;
      updatedTypes.push('puc');
    }
    if (input.dates.serviceDueDate !== undefined) {
      patch.serviceDueDate = input.dates.serviceDueDate;
      updatedTypes.push('service');
    }
    if (input.dates.fitnessExpiry !== undefined) {
      patch.fitnessExpiry = input.dates.fitnessExpiry;
      updatedTypes.push('fitness');
    }

    const [updated] = await db
      .update(vehicles)
      .set(patch)
      .where(eq(vehicles.id, existing.id))
      .returning();

    // Auto-cancel prior sent reminders for updated doc types so renewed docs don't nag
    for (const dt of updatedTypes) {
      await db
        .update(docExpiryReminders)
        .set({ status: 'cancelled' })
        .where(
          and(
            eq(docExpiryReminders.vehicleId, existing.id),
            eq(docExpiryReminders.docType, dt),
            eq(docExpiryReminders.status, 'sent'),
          ),
        );
    }

    if (input.actorUserId) {
      await auditService.record({
        branchId: input.branchId,
        actorUserId: input.actorUserId,
        action: 'vehicle.documents_updated',
        entityType: 'vehicle',
        entityId: existing.id,
        afterState: input.dates,
      });
    }

    return updated!;
  },

  async listExpiringVehicles(branchId: string, withinDays = 30, now = new Date()) {
    const db = getDb();
    const todayStr = toIsoDate(now);
    const rows = await db
      .select({
        vehicle: vehicles,
        customerName: customers.fullName,
        customerPhone: customers.phone,
      })
      .from(vehicles)
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .where(eq(vehicles.branchId, branchId));

    const alerts: Array<{
      vehicleId: string;
      plateFormatted: string;
      brand: string;
      model: string;
      customerName: string;
      customerPhone: string;
      docType: DocType;
      dueDate: string;
      daysRemaining: number;
    }> = [];

    for (const row of rows) {
      const v = row.vehicle;
      const checks: Array<[DocType, string | null | undefined]> = [
        ['insurance', v.insuranceExpiry],
        ['puc', v.pucExpiry],
        ['service', v.serviceDueDate],
        ['fitness', v.fitnessExpiry],
      ];
      for (const [docType, due] of checks) {
        if (!due) continue;
        const daysRemaining = daysBetween(todayStr, due);
        if (daysRemaining <= withinDays) {
          alerts.push({
            vehicleId: v.id,
            plateFormatted: v.plateFormatted,
            brand: v.brand,
            model: v.model,
            customerName: row.customerName,
            customerPhone: row.customerPhone,
            docType,
            dueDate: due,
            daysRemaining,
          });
        }
      }
    }

    return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
  },

  async runDocExpiryReminders(branchId: string, actorUserId: string, now = new Date()) {
    const db = getDb();
    const todayStr = toIsoDate(now);
    const rows = await db
      .select({
        vehicle: vehicles,
        customer: customers,
        consent: customerConsents,
      })
      .from(vehicles)
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .leftJoin(customerConsents, eq(customerConsents.customerId, customers.id))
      .where(eq(vehicles.branchId, branchId));

    let sent = 0;
    let skippedOptOut = 0;
    let deduplicated = 0;

    for (const row of rows) {
      const v = row.vehicle;
      const c = row.customer;
      const checks: Array<[DocType, string | null | undefined]> = [
        ['insurance', v.insuranceExpiry],
        ['puc', v.pucExpiry],
        ['service', v.serviceDueDate],
        ['fitness', v.fitnessExpiry],
      ];

      for (const [docType, due] of checks) {
        if (!due) continue;
        const diff = daysBetween(todayStr, due);
        const matchingWindow = REMINDER_WINDOWS.find((w) => w === diff);
        if (!matchingWindow) continue;

        if (
          row.consent &&
          (!row.consent.transactionalWhatsapp ||
            !row.consent.marketingWhatsapp ||
            row.consent.marketingOptOutAt)
        ) {
          skippedOptOut += 1;
          continue;
        }

        const existing = await db
          .select({ id: docExpiryReminders.id })
          .from(docExpiryReminders)
          .where(
            and(
              eq(docExpiryReminders.vehicleId, v.id),
              eq(docExpiryReminders.docType, docType),
              eq(docExpiryReminders.dueDate, due),
              eq(docExpiryReminders.daysBefore, matchingWindow),
              eq(docExpiryReminders.status, 'sent'),
            ),
          )
          .limit(1);

        if (existing.length > 0) {
          deduplicated += 1;
          continue;
        }

        await db.insert(docExpiryReminders).values({
          branchId,
          vehicleId: v.id,
          customerId: c.id,
          docType,
          dueDate: due,
          daysBefore: matchingWindow,
          status: 'sent',
          sentAt: now,
        });

        await db.insert(notifications).values({
          branchId,
          userId: actorUserId,
          type: 'doc_expiry_reminder',
          title: `${docType.toUpperCase()} expiry reminder (${matchingWindow}d)`,
          body: `${v.plateFormatted} (${c.fullName}) expires on ${due}.`,
          metadata: { vehicleId: v.id, docType, dueDate: due, daysBefore: matchingWindow },
        });

        sent += 1;
      }
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'doc_expiry.reminders_run',
      entityType: 'branch',
      entityId: branchId,
      afterState: { asOfDate: todayStr, sent, skippedOptOut, deduplicated },
    });

    return { asOfDate: todayStr, sent, skippedOptOut, deduplicated };
  },
};
