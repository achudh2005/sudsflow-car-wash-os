import { and, desc, eq, gte, lte, ne } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import { bookings, customers, vehicles } from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { equipmentService } from '../inventory/equipment.service.js';

const MAX_BAYS_PER_HOUR = 4;

export class BookingsService {
  async list(branchId: string) {
    const db = getDb();
    return db
      .select({
        booking: bookings,
        customerName: customers.fullName,
        customerPhone: customers.phone,
        plateFormatted: vehicles.plateFormatted,
      })
      .from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .leftJoin(vehicles, eq(bookings.vehicleId, vehicles.id))
      .where(eq(bookings.branchId, branchId))
      .orderBy(desc(bookings.scheduledAt))
      .limit(100);
  }

  async create(
    branchId: string,
    input: {
      customerId: string;
      vehicleId?: string;
      packageId?: string;
      scheduledAt: string;
      notes?: string;
    },
  ) {
    const db = getDb();
    const slot = new Date(input.scheduledAt);
    const windowStart = new Date(slot.getTime() - 30 * 60_000);
    const windowEnd = new Date(slot.getTime() + 30 * 60_000);

    const overlapping = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.branchId, branchId),
          ne(bookings.status, 'cancelled'),
          gte(bookings.scheduledAt, windowStart),
          lte(bookings.scheduledAt, windowEnd),
        ),
      );

    const capacity = await equipmentService.getEffectiveBayCapacity(branchId);
    if (overlapping.length >= capacity.availableBays) {
      throw Errors.conflict('Selected time slot is at full bay capacity. Choose another slot.');
    }

    const [created] = await db
      .insert(bookings)
      .values({
        branchId,
        customerId: input.customerId,
        vehicleId: input.vehicleId ?? null,
        packageId: input.packageId ?? null,
        scheduledAt: slot,
        notes: input.notes ?? null,
      })
      .returning();

    return created!;
  }

  async cancel(branchId: string, bookingId: string) {
    const db = getDb();
    const [updated] = await db
      .update(bookings)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(and(eq(bookings.id, bookingId), eq(bookings.branchId, branchId)))
      .returning();
    if (!updated) throw Errors.notFound('Booking');
    return updated;
  }

  async reschedule(branchId: string, bookingId: string, scheduledAt: string) {
    const db = getDb();
    const slot = new Date(scheduledAt);
    const windowStart = new Date(slot.getTime() - 30 * 60_000);
    const windowEnd = new Date(slot.getTime() + 30 * 60_000);

    const overlapping = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.branchId, branchId),
          ne(bookings.id, bookingId),
          ne(bookings.status, 'cancelled'),
          gte(bookings.scheduledAt, windowStart),
          lte(bookings.scheduledAt, windowEnd),
        ),
      );

    const capacity = await equipmentService.getEffectiveBayCapacity(branchId);
    if (overlapping.length >= capacity.availableBays) {
      throw Errors.conflict('Selected time slot is at full bay capacity. Choose another slot.');
    }

    const [updated] = await db
      .update(bookings)
      .set({ scheduledAt: slot, status: 'confirmed', updatedAt: new Date() })
      .where(and(eq(bookings.id, bookingId), eq(bookings.branchId, branchId)))
      .returning();
    if (!updated) throw Errors.notFound('Booking');
    return updated;
  }
}

export const bookingsService = new BookingsService();
