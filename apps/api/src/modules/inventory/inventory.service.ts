import { and, asc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import { inventoryItems, inventoryTransactions } from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';

export class InventoryService {
  async list(branchId: string) {
    const db = getDb();
    const items = await db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.branchId, branchId))
      .orderBy(asc(inventoryItems.name));

    const lowStock = items.filter((i) => i.currentStock <= i.minStock);
    const totalValuationPaise = items.reduce(
      (sum, i) => sum + i.currentStock * i.unitCostPaise,
      0,
    );

    return { items, lowStockCount: lowStock.length, totalValuationPaise };
  }

  async createItem(
    branchId: string,
    input: {
      name: string;
      category: string;
      unit: string;
      currentStock: number;
      minStock: number;
      unitCostPaise: number;
    },
  ) {
    const db = getDb();
    const [created] = await db
      .insert(inventoryItems)
      .values({ branchId, ...input })
      .returning();
    return created!;
  }

  async adjustStock(
    branchId: string,
    actorUserId: string,
    itemId: string,
    input: {
      type: 'purchase' | 'usage' | 'wastage' | 'adjustment';
      quantityDelta: number;
      unitCostPaise?: number;
      notes?: string;
    },
  ) {
    const db = getDb();
    const [item] = await db
      .select()
      .from(inventoryItems)
      .where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.branchId, branchId)))
      .limit(1);
    if (!item) throw Errors.notFound('Inventory Item');

    const nextStock = Math.max(0, item.currentStock + input.quantityDelta);
    const [updated] = await db
      .update(inventoryItems)
      .set({
        currentStock: nextStock,
        ...(input.unitCostPaise !== undefined ? { unitCostPaise: input.unitCostPaise } : {}),
        updatedAt: new Date(),
      })
      .where(eq(inventoryItems.id, itemId))
      .returning();

    await db.insert(inventoryTransactions).values({
      branchId,
      itemId,
      type: input.type,
      quantityDelta: input.quantityDelta,
      unitCostPaise: input.unitCostPaise ?? item.unitCostPaise,
      notes: input.notes ?? null,
      createdByUserId: actorUserId,
    });

    return updated!;
  }
}

export const inventoryService = new InventoryService();
