import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { formatIndianPlate, normalizeIndianPlate } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import { customers, serviceOrders, vehicles } from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export class VehiclesService {
  async list(branchId: string, search?: string) {
    const db = getDb();
    const conditions = [eq(vehicles.branchId, branchId)];
    if (search && search.trim()) {
      const pattern = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(vehicles.plateNumber, pattern),
          ilike(vehicles.plateFormatted, pattern),
          ilike(vehicles.brand, pattern),
          ilike(vehicles.model, pattern),
        )!,
      );
    }

    return db
      .select({
        vehicle: vehicles,
        customerName: customers.fullName,
        customerPhone: customers.phone,
        totalVisits: customers.totalVisits,
      })
      .from(vehicles)
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .where(and(...conditions))
      .orderBy(desc(vehicles.updatedAt))
      .limit(100);
  }

  async lookupByPlate(branchId: string, rawPlate: string) {
    const db = getDb();
    const plate = normalizeIndianPlate(rawPlate);
    if (!plate) return null;

    const [row] = await db
      .select({
        vehicle: vehicles,
        customer: customers,
      })
      .from(vehicles)
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .where(and(eq(vehicles.branchId, branchId), eq(vehicles.plateNumber, plate)))
      .limit(1);

    if (!row) return null;

    const [lastOrder] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.branchId, branchId), eq(serviceOrders.vehicleId, row.vehicle.id)))
      .orderBy(desc(serviceOrders.createdAt))
      .limit(1);

    return {
      vehicle: row.vehicle,
      customer: row.customer,
      visitNumber: row.customer.totalVisits + 1,
      lastPackageId: lastOrder?.packageId ?? null,
    };
  }

  async create(
    branchId: string,
    actorUserId: string,
    input: {
      customerId: string;
      plateNumber: string;
      brand: string;
      model: string;
      category: string;
      color?: string;
      insuranceExpiry?: string;
      pucExpiry?: string;
      notes?: string;
    },
  ) {
    const db = getDb();
    const plate = normalizeIndianPlate(input.plateNumber);

    const existing = await db
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(and(eq(vehicles.branchId, branchId), eq(vehicles.plateNumber, plate)))
      .limit(1);

    if (existing.length > 0) {
      throw Errors.conflict(`Vehicle ${formatIndianPlate(plate)} is already registered`);
    }

    const [created] = await db
      .insert(vehicles)
      .values({
        branchId,
        customerId: input.customerId,
        plateNumber: plate,
        plateFormatted: formatIndianPlate(plate),
        brand: input.brand,
        model: input.model,
        category: input.category,
        color: input.color || null,
        insuranceExpiry: input.insuranceExpiry || null,
        pucExpiry: input.pucExpiry || null,
        notes: input.notes || null,
      })
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'VEHICLE_CREATED',
      entityType: 'vehicle',
      entityId: created!.id,
      afterState: { plateFormatted: created!.plateFormatted, brand: created!.brand },
    });

    return created!;
  }

  async update(
    branchId: string,
    actorUserId: string,
    vehicleId: string,
    input: Partial<{
      plateNumber: string;
      brand: string;
      model: string;
      category: string;
      color: string;
      notes: string;
    }>,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, vehicleId), eq(vehicles.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Vehicle');

    const nextPlate = input.plateNumber ? normalizeIndianPlate(input.plateNumber) : undefined;
    const [updated] = await db
      .update(vehicles)
      .set({
        ...(nextPlate ? { plateNumber: nextPlate, plateFormatted: formatIndianPlate(nextPlate) } : {}),
        ...(input.brand !== undefined ? { brand: input.brand } : {}),
        ...(input.model !== undefined ? { model: input.model } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.color !== undefined ? { color: input.color || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(vehicles.id, vehicleId), eq(vehicles.branchId, branchId)))
      .returning();

    await auditService.record({
      branchId,
      actorUserId,
      action: 'VEHICLE_UPDATED',
      entityType: 'vehicle',
      entityId: vehicleId,
      beforeState: { plateFormatted: existing.plateFormatted },
      afterState: { plateFormatted: updated!.plateFormatted },
    });

    return updated!;
  }
}

export const vehiclesService = new VehiclesService();
