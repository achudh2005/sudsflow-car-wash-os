import { eq } from 'drizzle-orm';
import { forecastNext14Days } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import {
  inventoryItems,
  packageConsumables,
  serviceOrders,
} from '../../db/schema/index.js';

export const forecastService = {
  async get14DayForecast(branchId: string, startDateStr = new Date().toISOString().slice(0, 10)) {
    const db = getDb();
    const orders = await db
      .select({ createdAt: serviceOrders.createdAt, status: serviceOrders.status })
      .from(serviceOrders)
      .where(eq(serviceOrders.branchId, branchId));

    const byDate = new Map<string, number>();
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const d = o.createdAt.toISOString().slice(0, 10);
      byDate.set(d, (byDate.get(d) ?? 0) + 1);
    }

    const history = Array.from(byDate.entries()).map(([date, carsCount]) => ({
      date,
      carsCount,
    }));

    // Kerala / India festival calendar examples for lift explanation
    const year = startDateStr.slice(0, 4);
    const festivalDates = new Set<string>([
      `${year}-04-14`, // Vishu
      `${year}-08-26`, // Onam
      `${year}-12-25`, // Christmas
    ]);

    const forecast = forecastNext14Days(history, startDateStr, 6, festivalDates);
    const next7Cars = forecast.days.slice(0, 7).reduce((s, d) => s + d.expectedCars, 0);

    // Stock prep suggestions (read-only: never modifies inventory automatically)
    const consumables = await db.select().from(packageConsumables);
    const items = await db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.branchId, branchId));

    const itemUsagePerWash = new Map<string, number>();
    for (const c of consumables) {
      itemUsagePerWash.set(
        c.itemId,
        Math.max(itemUsagePerWash.get(c.itemId) ?? 0, c.quantityPerWash),
      );
    }

    const stockPrepAlerts = items
      .map((item) => {
        const perWash = itemUsagePerWash.get(item.id) ?? 0;
        const projectedNeed = perWash * next7Cars;
        const projectedRemaining = item.currentStock - projectedNeed;
        return {
          itemId: item.id,
          name: item.name,
          unit: item.unit,
          currentStock: item.currentStock,
          minStock: item.minStock,
          projectedWeeklyNeed: projectedNeed,
          projectedRemaining,
          needsRestock: projectedRemaining < item.minStock,
        };
      })
      .filter((s) => s.needsRestock);

    return {
      ...forecast,
      next7Cars,
      stockPrepAlerts,
    };
  },
};
