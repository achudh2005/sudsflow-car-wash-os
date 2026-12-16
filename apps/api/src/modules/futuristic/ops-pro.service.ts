import { and, desc, eq } from 'drizzle-orm';
import {
  computeChemicalDosage,
  computeStaffWorkloadScore,
  recommendOptimalBay,
  simulateQueueDrain,
  type VehicleCategory,
} from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  bayTelemetry,
  inventoryItems,
  keyRackSlots,
  serviceOrders,
  shiftSwaps,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export const opsProService = {
  // Feature 36: Live Bay Sensor Telemetry
  async recordTelemetry(input: {
    branchId: string;
    actorUserId: string;
    bayNumber: string;
    waterPsi: number;
    foamRatioPct: number;
    powerKwX10: number;
  }) {
    const db = getDb();
    const alertTriggered = input.waterPsi < 900 || input.waterPsi > 2800 || input.foamRatioPct < 2;
    const [row] = await db
      .insert(bayTelemetry)
      .values({
        branchId: input.branchId,
        bayNumber: input.bayNumber,
        waterPsi: input.waterPsi,
        foamRatioPct: input.foamRatioPct,
        powerKwX10: input.powerKwX10,
        alertTriggered,
      })
      .returning();

    if (alertTriggered) {
      await auditService.record({
        branchId: input.branchId,
        actorUserId: input.actorUserId,
        action: 'bay_telemetry.alert',
        entityType: 'bay_telemetry',
        entityId: row!.id,
        afterState: { bayNumber: input.bayNumber, waterPsi: input.waterPsi, foamRatioPct: input.foamRatioPct },
      });
    }

    return row!;
  },

  async listTelemetry(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(bayTelemetry)
      .where(eq(bayTelemetry.branchId, branchId))
      .orderBy(desc(bayTelemetry.recordedAt))
      .limit(50);
  },

  // Feature 37: Chemical Dilution & Dosing Calculator
  getChemicalDosage(category: VehicleCategory, dirtLevel: 'light' | 'medium' | 'heavy') {
    return computeChemicalDosage({ category, dirtLevel });
  },

  // Feature 39: Staff Wellness & Fatigue Score
  getStaffWorkload(washesWithoutBreak: number, hoursWorked: number) {
    return computeStaffWorkloadScore(washesWithoutBreak, hoursWorked);
  },

  // Feature 40: Shift Swap Marketplace
  async createShiftSwap(input: {
    branchId: string;
    requesterUserId: string;
    shiftDate: string;
    reason: string;
  }) {
    const db = getDb();
    const [swap] = await db
      .insert(shiftSwaps)
      .values({
        branchId: input.branchId,
        requesterUserId: input.requesterUserId,
        shiftDate: input.shiftDate,
        reason: input.reason,
        status: 'open',
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.requesterUserId,
      action: 'shift_swap.requested',
      entityType: 'shift_swap',
      entityId: swap!.id,
      afterState: { shiftDate: input.shiftDate },
    });

    return swap!;
  },

  async listShiftSwaps(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(shiftSwaps)
      .where(eq(shiftSwaps.branchId, branchId))
      .orderBy(desc(shiftSwaps.createdAt))
      .limit(50);
  },

  async claimShiftSwap(input: { branchId: string; actorUserId: string; swapId: string }) {
    const db = getDb();
    const [swap] = await db
      .select()
      .from(shiftSwaps)
      .where(and(eq(shiftSwaps.id, input.swapId), eq(shiftSwaps.branchId, input.branchId)))
      .limit(1);

    if (!swap) throw Errors.notFound('Shift swap request');
    if (swap.status !== 'open') throw Errors.validation('Shift swap is already claimed or closed');
    if (swap.requesterUserId === input.actorUserId) {
      throw Errors.validation('You cannot claim your own shift swap');
    }

    const [updated] = await db
      .update(shiftSwaps)
      .set({ claimedByUserId: input.actorUserId, status: 'claimed' })
      .where(eq(shiftSwaps.id, swap.id))
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'shift_swap.claimed',
      entityType: 'shift_swap',
      entityId: swap.id,
    });

    return updated!;
  },

  // Feature 41: NFC / QR Key Rack Locator
  async assignKeyRack(input: {
    branchId: string;
    actorUserId: string;
    slotCode: string;
    orderId: string | null;
  }) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(keyRackSlots)
      .where(and(eq(keyRackSlots.branchId, input.branchId), eq(keyRackSlots.slotCode, input.slotCode)))
      .limit(1);

    const [slot] = existing
      ? await db
          .update(keyRackSlots)
          .set({ orderId: input.orderId, updatedAt: new Date() })
          .where(eq(keyRackSlots.id, existing.id))
          .returning()
      : await db
          .insert(keyRackSlots)
          .values({
            branchId: input.branchId,
            slotCode: input.slotCode,
            orderId: input.orderId,
          })
          .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'key_rack.updated',
      entityType: 'key_rack_slot',
      entityId: slot!.id,
      afterState: { slotCode: input.slotCode, orderId: input.orderId },
    });

    return slot!;
  },

  async listKeyRack(branchId: string) {
    const db = getDb();
    return db
      .select()
      .from(keyRackSlots)
      .where(eq(keyRackSlots.branchId, branchId))
      .orderBy(keyRackSlots.slotCode);
  },

  // Feature 45: Optimal Bay Balancer
  async getOptimalBay(branchId: string) {
    const db = getDb();
    const orders = await db
      .select({ bayNumber: serviceOrders.bayNumber, status: serviceOrders.status })
      .from(serviceOrders)
      .where(eq(serviceOrders.branchId, branchId));

    const bayNames = ['Bay 1', 'Bay 2', 'Bay 3'];
    const bays = bayNames.map((bayNumber) => {
      const activeJobs = orders.filter(
        (o) =>
          o.bayNumber === bayNumber &&
          o.status !== 'delivered' &&
          o.status !== 'cancelled',
      ).length;
      return { bayNumber, activeJobs, outOfService: false };
    });

    return {
      recommendedBay: recommendOptimalBay(bays),
      bays,
    };
  },

  // Feature 47: Supplier Reorder PO Drafts (from low-stock inventory)
  async getLowStockReorderDrafts(branchId: string) {
    const db = getDb();
    const items = await db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.branchId, branchId));

    const lowItems = items.filter((item) => item.currentStock <= item.minStock);
    return {
      drafts: lowItems.map((item) => ({
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        currentStock: item.currentStock,
        minStock: item.minStock,
        suggestedOrderQty: Math.max(5, item.minStock * 2 - item.currentStock),
      })),
    };
  },

  // Feature 48: Queue-Drain Bottleneck Simulator
  simulateBottleneck(input: {
    queueLength: number;
    activeBays: number;
    avgMinutesPerCar: number;
    extraStaffBoostPct?: number;
  }) {
    return simulateQueueDrain(input);
  },

  // Feature 49: Digital SOP Guides
  getDigitalSops() {
    return [
      {
        stage: 'washing_started',
        title: 'Pre-Rinse & pH-Neutral Snow Foam',
        steps: [
          'Check Care Profile & EV Safety lock before pressure rinse.',
          'Apply snow foam at 1:10 dilution; dwell 3 minutes.',
          'Two-bucket microfiber wash top-to-bottom.',
        ],
      },
      {
        stage: 'interior_cleaning',
        title: 'Interior Vacuum & Matte Trim Care',
        steps: [
          'Vacuum seats, rails, and boot with crevice nozzle.',
          'Wipe infotainment screen with dry lens cloth only.',
        ],
      },
      {
        stage: 'quality_check',
        title: '12-Point Sunlight & Gloss Inspection',
        steps: [
          'Inspect lower rocker panels, alloy barrels, and glass streaks.',
          'Return key from Key Rack slot and confirm valuables checklist.',
        ],
      },
    ];
  },
};
