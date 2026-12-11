import { and, desc, eq, inArray } from 'drizzle-orm';
import { computeDailyUtilityMetrics, computeMeterDelta } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import { serviceOrders, utilityReadings } from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';

export type UtilityReadingType = 'water_meter' | 'water_tanker' | 'electricity_meter';

export const utilitiesService = {
  async recordReading(input: {
    branchId: string;
    actorUserId: string;
    readingDate: string;
    readingType: UtilityReadingType;
    meterValue?: number | null;
    tankerLitres?: number;
    unitRatePaise: number;
    totalCostPaise?: number;
    photoUrl?: string;
    notes?: string;
  }) {
    const db = getDb();
    let deltaUnits = 0;

    if (input.readingType === 'water_tanker') {
      deltaUnits = Math.max(0, input.tankerLitres ?? 0);
    } else if (input.meterValue !== undefined && input.meterValue !== null) {
      const [prev] = await db
        .select()
        .from(utilityReadings)
        .where(
          and(
            eq(utilityReadings.branchId, input.branchId),
            eq(utilityReadings.readingType, input.readingType),
          ),
        )
        .orderBy(desc(utilityReadings.readingDate), desc(utilityReadings.createdAt))
        .limit(1);

      deltaUnits = computeMeterDelta({
        previousReading: prev?.meterValue ?? null,
        currentReading: input.meterValue,
      });
    }

    const totalCostPaise =
      input.totalCostPaise !== undefined
        ? input.totalCostPaise
        : deltaUnits * Math.max(0, input.unitRatePaise);

    const [created] = await db
      .insert(utilityReadings)
      .values({
        branchId: input.branchId,
        readingDate: input.readingDate,
        readingType: input.readingType,
        meterValue: input.meterValue ?? null,
        deltaUnits,
        unitRatePaise: input.unitRatePaise,
        totalCostPaise,
        photoUrl: input.photoUrl ?? null,
        notes: input.notes ?? null,
        recordedByUserId: input.actorUserId,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'utilities.reading_recorded',
      entityType: 'utility_reading',
      entityId: created!.id,
      afterState: {
        readingType: input.readingType,
        deltaUnits,
        totalCostPaise,
      },
    });

    return created!;
  },

  async getAnalytics(branchId: string, benchmarkLitresPerWash = 140) {
    const db = getDb();
    const readings = await db
      .select()
      .from(utilityReadings)
      .where(eq(utilityReadings.branchId, branchId))
      .orderBy(desc(utilityReadings.readingDate), desc(utilityReadings.createdAt))
      .limit(100);

    const completedOrders = await db
      .select({
        id: serviceOrders.id,
        createdAt: serviceOrders.createdAt,
      })
      .from(serviceOrders)
      .where(
        and(
          eq(serviceOrders.branchId, branchId),
          inArray(serviceOrders.status, ['ready_for_pickup', 'delivered']),
        ),
      );

    const washesByDate = new Map<string, number>();
    for (const o of completedOrders) {
      const d = o.createdAt.toISOString().slice(0, 10);
      washesByDate.set(d, (washesByDate.get(d) ?? 0) + 1);
    }

    const byDate = new Map<
      string,
      { waterLitres: number; powerUnitsKwh: number; totalCostPaise: number }
    >();
    for (const r of readings) {
      const cur = byDate.get(r.readingDate) ?? {
        waterLitres: 0,
        powerUnitsKwh: 0,
        totalCostPaise: 0,
      };
      if (r.readingType === 'water_meter' || r.readingType === 'water_tanker') {
        cur.waterLitres += r.deltaUnits;
      } else if (r.readingType === 'electricity_meter') {
        cur.powerUnitsKwh += r.deltaUnits;
      }
      cur.totalCostPaise += r.totalCostPaise;
      byDate.set(r.readingDate, cur);
    }

    const daily = Array.from(byDate.entries()).map(([dateStr, agg]) => {
      const washesCount = washesByDate.get(dateStr) ?? 0;
      const metrics = computeDailyUtilityMetrics({
        ...agg,
        washesCount,
        benchmarkLitresPerWash,
      });
      return {
        date: dateStr,
        ...agg,
        washesCount,
        ...metrics,
      };
    });

    const totalWater = daily.reduce((s, d) => s + d.waterLitres, 0);
    const totalPower = daily.reduce((s, d) => s + d.powerUnitsKwh, 0);
    const totalCostPaise = daily.reduce((s, d) => s + d.totalCostPaise, 0);
    const totalWashesWithReadings = daily.reduce((s, d) => s + d.washesCount, 0);

    return {
      readings,
      daily,
      summary: {
        avgWaterLitresPerWash:
          totalWashesWithReadings > 0 ? Math.round(totalWater / totalWashesWithReadings) : null,
        avgPowerUnitsPerWash:
          totalWashesWithReadings > 0
            ? Number((totalPower / totalWashesWithReadings).toFixed(2))
            : null,
        avgUtilityCostPerWashPaise:
          totalWashesWithReadings > 0 ? Math.round(totalCostPaise / totalWashesWithReadings) : null,
        leakAlerts: daily.filter((d) => d.leakSuspected),
      },
    };
  },
};
