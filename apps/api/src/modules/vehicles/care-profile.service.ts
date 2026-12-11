import { and, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  bookings,
  careProfileAcknowledgements,
  serviceOrders,
  servicePackages,
  vehicleCareProfiles,
  vehicles,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { AppError } from '../../utils/errors.js';

export type PaintType = 'standard' | 'matte' | 'ceramic_coated' | 'wrapped' | 'vintage';

export interface CareProfileInput {
  paintType?: PaintType;
  restrictions?: string[];
  standingInstructions?: string | null;
  isCritical?: boolean;
  preferredPackageId?: string | null;
  preferredAddonIds?: string[];
  preferredPickupTime?: string | null;
}

export const careProfileService = {
  async getByVehicleId(branchId: string, vehicleId: string) {
    const db = getDb();
    const [profile] = await db
      .select()
      .from(vehicleCareProfiles)
      .where(
        and(
          eq(vehicleCareProfiles.branchId, branchId),
          eq(vehicleCareProfiles.vehicleId, vehicleId),
        ),
      )
      .limit(1);
    return profile ?? null;
  },

  async upsertByVehicleId(input: {
    branchId: string;
    vehicleId: string;
    actorUserId?: string;
    data: CareProfileInput;
  }) {
    const db = getDb();
    const [veh] = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, input.vehicleId), eq(vehicles.branchId, input.branchId)))
      .limit(1);
    if (!veh) throw new AppError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found.');

    const existing = await this.getByVehicleId(input.branchId, input.vehicleId);
    const now = new Date();

    if (existing) {
      const [updated] = await db
        .update(vehicleCareProfiles)
        .set({
          ...(input.data.paintType !== undefined ? { paintType: input.data.paintType } : {}),
          ...(input.data.restrictions !== undefined
            ? { restrictions: input.data.restrictions }
            : {}),
          ...(input.data.standingInstructions !== undefined
            ? { standingInstructions: input.data.standingInstructions }
            : {}),
          ...(input.data.isCritical !== undefined ? { isCritical: input.data.isCritical } : {}),
          ...(input.data.preferredPackageId !== undefined
            ? { preferredPackageId: input.data.preferredPackageId }
            : {}),
          ...(input.data.preferredAddonIds !== undefined
            ? { preferredAddonIds: input.data.preferredAddonIds }
            : {}),
          ...(input.data.preferredPickupTime !== undefined
            ? { preferredPickupTime: input.data.preferredPickupTime }
            : {}),
          updatedByUserId: input.actorUserId ?? null,
          updatedAt: now,
        })
        .where(eq(vehicleCareProfiles.id, existing.id))
        .returning();

      if (input.actorUserId) {
        await auditService.record({
          branchId: input.branchId,
          actorUserId: input.actorUserId,
          action: 'care_profile.updated',
          entityType: 'vehicle',
          entityId: input.vehicleId,
          beforeState: existing,
          afterState: updated,
        });
      }
      return updated!;
    }

    const [created] = await db
      .insert(vehicleCareProfiles)
      .values({
        branchId: input.branchId,
        vehicleId: input.vehicleId,
        paintType: input.data.paintType ?? 'standard',
        restrictions: input.data.restrictions ?? [],
        standingInstructions: input.data.standingInstructions ?? null,
        isCritical: input.data.isCritical ?? false,
        preferredPackageId: input.data.preferredPackageId ?? null,
        preferredAddonIds: input.data.preferredAddonIds ?? [],
        preferredPickupTime: input.data.preferredPickupTime ?? null,
        updatedByUserId: input.actorUserId ?? null,
      })
      .returning();

    if (input.actorUserId) {
      await auditService.record({
        branchId: input.branchId,
        actorUserId: input.actorUserId,
        action: 'care_profile.created',
        entityType: 'vehicle',
        entityId: input.vehicleId,
        afterState: created,
      });
    }
    return created!;
  },

  async acknowledgeForOrder(input: {
    branchId: string;
    orderId: string;
    actorUserId: string;
  }) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, input.orderId), eq(serviceOrders.branchId, input.branchId)))
      .limit(1);
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Service Order not found.');

    const [existing] = await db
      .select()
      .from(careProfileAcknowledgements)
      .where(
        and(
          eq(careProfileAcknowledgements.orderId, order.id),
          eq(careProfileAcknowledgements.acknowledgedByUserId, input.actorUserId),
        ),
      )
      .limit(1);
    if (existing) return existing;

    const [created] = await db
      .insert(careProfileAcknowledgements)
      .values({
        branchId: input.branchId,
        orderId: order.id,
        vehicleId: order.vehicleId,
        acknowledgedByUserId: input.actorUserId,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'care_profile.acknowledged',
      entityType: 'order',
      entityId: order.id,
      afterState: { vehicleId: order.vehicleId },
    });

    return created!;
  },

  async isOrderCriticalAcknowledged(branchId: string, orderId: string, vehicleId: string) {
    const db = getDb();
    const profile = await this.getByVehicleId(branchId, vehicleId);
    if (!profile || !profile.isCritical) return { required: false, acknowledged: true };

    const acks = await db
      .select({ id: careProfileAcknowledgements.id })
      .from(careProfileAcknowledgements)
      .where(eq(careProfileAcknowledgements.orderId, orderId))
      .limit(1);

    return { required: true, acknowledged: acks.length > 0 };
  },

  async getGarageByToken(token: string) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.statusToken, token))
      .limit(1);
    if (!order) throw new AppError(404, 'STATUS_NOT_FOUND', 'Status token not found.');

    const customerVehicles = await db
      .select()
      .from(vehicles)
      .where(
        and(eq(vehicles.branchId, order.branchId), eq(vehicles.customerId, order.customerId)),
      );

    const profiles = await db
      .select()
      .from(vehicleCareProfiles)
      .where(eq(vehicleCareProfiles.branchId, order.branchId));

    const packages = await db
      .select({ id: servicePackages.id, name: servicePackages.name })
      .from(servicePackages)
      .where(
        and(eq(servicePackages.branchId, order.branchId), eq(servicePackages.isActive, true)),
      );

    return {
      customerId: order.customerId,
      vehicles: customerVehicles.map((v) => ({
        ...v,
        careProfile: profiles.find((p) => p.vehicleId === v.id) ?? null,
      })),
      packages,
    };
  },

  async updateGarageVehicleByToken(input: {
    token: string;
    vehicleId: string;
    data: CareProfileInput;
  }) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.statusToken, input.token))
      .limit(1);
    if (!order) throw new AppError(404, 'STATUS_NOT_FOUND', 'Status token not found.');

    const [veh] = await db
      .select()
      .from(vehicles)
      .where(
        and(
          eq(vehicles.id, input.vehicleId),
          eq(vehicles.branchId, order.branchId),
          eq(vehicles.customerId, order.customerId),
        ),
      )
      .limit(1);
    if (!veh) {
      throw new AppError(403, 'FORBIDDEN_VEHICLE', 'Vehicle does not belong to this customer.');
    }

    return this.upsertByVehicleId({
      branchId: order.branchId,
      vehicleId: veh.id,
      data: input.data,
    });
  },

  async rebookFromGarage(input: {
    token: string;
    vehicleId: string;
    scheduledAt?: string;
  }) {
    const db = getDb();
    const [order] = await db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.statusToken, input.token))
      .limit(1);
    if (!order) throw new AppError(404, 'STATUS_NOT_FOUND', 'Status token not found.');

    const [veh] = await db
      .select()
      .from(vehicles)
      .where(
        and(
          eq(vehicles.id, input.vehicleId),
          eq(vehicles.branchId, order.branchId),
          eq(vehicles.customerId, order.customerId),
        ),
      )
      .limit(1);
    if (!veh) {
      throw new AppError(403, 'FORBIDDEN_VEHICLE', 'Vehicle does not belong to this customer.');
    }

    const profile = await this.getByVehicleId(order.branchId, veh.id);
    const packageId = profile?.preferredPackageId ?? order.packageId;
    const scheduled = input.scheduledAt
      ? new Date(input.scheduledAt)
      : new Date(Date.now() + 24 * 3600 * 1000);

    const [booking] = await db
      .insert(bookings)
      .values({
        branchId: order.branchId,
        customerId: order.customerId,
        vehicleId: veh.id,
        packageId,
        addonIds: profile?.preferredAddonIds ?? [],
        scheduledAt: scheduled,
        status: 'confirmed',
        notes: 'Rebooked with My Garage usual package',
      })
      .returning();

    return booking!;
  },
};
