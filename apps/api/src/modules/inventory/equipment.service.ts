import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  equipmentAssets,
  equipmentServiceLogs,
  expenseCategories,
  expenses,
} from '../../db/schema/index.js';
import { auditService } from '../audit/audit.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { AppError } from '../../utils/errors.js';

export const DEFAULT_BAY_COUNT = 4;

export const equipmentService = {
  async getEffectiveBayCapacity(branchId: string): Promise<{
    totalBays: number;
    outOfServiceBays: string[];
    availableBays: number;
  }> {
    const db = getDb();
    const down = await db
      .select({ bayNumber: equipmentAssets.bayNumber })
      .from(equipmentAssets)
      .where(
        and(
          eq(equipmentAssets.branchId, branchId),
          eq(equipmentAssets.status, 'out_of_service'),
        ),
      );
    const distinctDownBays = Array.from(
      new Set(down.map((d) => d.bayNumber).filter((b): b is string => Boolean(b))),
    );
    const availableBays = Math.max(0, DEFAULT_BAY_COUNT - distinctDownBays.length);
    return {
      totalBays: DEFAULT_BAY_COUNT,
      outOfServiceBays: distinctDownBays,
      availableBays,
    };
  },

  async listEquipment(branchId: string) {
    const db = getDb();
    const assets = await db
      .select()
      .from(equipmentAssets)
      .where(eq(equipmentAssets.branchId, branchId))
      .orderBy(desc(equipmentAssets.createdAt));

    const logs = await db
      .select()
      .from(equipmentServiceLogs)
      .where(eq(equipmentServiceLogs.branchId, branchId))
      .orderBy(desc(equipmentServiceLogs.createdAt))
      .limit(50);

    const capacity = await this.getEffectiveBayCapacity(branchId);
    const monthlyCostPaise = logs.reduce((sum, l) => sum + (l.costPaise ?? 0), 0);

    return { assets, logs, capacity, monthlyCostPaise };
  },

  async createEquipment(input: {
    branchId: string;
    actorUserId: string;
    name: string;
    category: string;
    bayNumber?: string | null;
    purchaseDate?: string | null;
    purchasePricePaise?: number;
    warrantyExpiry?: string | null;
    vendorContact?: string | null;
    maintenanceIntervalDays?: number;
  }) {
    const db = getDb();
    const [created] = await db
      .insert(equipmentAssets)
      .values({
        branchId: input.branchId,
        name: input.name,
        category: input.category,
        bayNumber: input.bayNumber ?? null,
        purchaseDate: input.purchaseDate ?? null,
        purchasePricePaise: input.purchasePricePaise ?? 0,
        warrantyExpiry: input.warrantyExpiry ?? null,
        vendorContact: input.vendorContact ?? null,
        maintenanceIntervalDays: input.maintenanceIntervalDays ?? 30,
        status: 'working',
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'equipment.created',
      entityType: 'equipment_asset',
      entityId: created!.id,
      afterState: created,
    });

    return created!;
  },

  async reportIssue(input: {
    branchId: string;
    equipmentId: string;
    actorUserId: string;
    status: 'needs_attention' | 'out_of_service';
    notes: string;
    photoUrl?: string;
  }) {
    const db = getDb();
    const [asset] = await db
      .select()
      .from(equipmentAssets)
      .where(
        and(
          eq(equipmentAssets.id, input.equipmentId),
          eq(equipmentAssets.branchId, input.branchId),
        ),
      )
      .limit(1);
    if (!asset) throw new AppError(404, 'EQUIPMENT_NOT_FOUND', 'Equipment not found.');

    const [updated] = await db
      .update(equipmentAssets)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(equipmentAssets.id, asset.id))
      .returning();

    const [log] = await db
      .insert(equipmentServiceLogs)
      .values({
        branchId: input.branchId,
        equipmentId: asset.id,
        logType: 'issue',
        notes: input.notes,
        photoUrl: input.photoUrl ?? null,
        reportedByUserId: input.actorUserId,
      })
      .returning();

    await notificationsService.notifyOwners(input.branchId, {
      type: 'equipment_issue',
      title: `Equipment ${input.status.replace(/_/g, ' ')}: ${asset.name}`,
      body: input.notes,
      metadata: { equipmentId: asset.id, bayNumber: asset.bayNumber },
    });

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'equipment.issue_reported',
      entityType: 'equipment_asset',
      entityId: asset.id,
      beforeState: { status: asset.status },
      afterState: { status: input.status, notes: input.notes },
    });

    return { asset: updated!, log: log! };
  },

  async completeService(input: {
    branchId: string;
    equipmentId: string;
    actorUserId: string;
    notes: string;
    costPaise: number;
    confirmExpense: boolean;
  }) {
    const db = getDb();
    const [asset] = await db
      .select()
      .from(equipmentAssets)
      .where(
        and(
          eq(equipmentAssets.id, input.equipmentId),
          eq(equipmentAssets.branchId, input.branchId),
        ),
      )
      .limit(1);
    if (!asset) throw new AppError(404, 'EQUIPMENT_NOT_FOUND', 'Equipment not found.');

    let postedExpenseId: string | null = null;
    if (input.confirmExpense && input.costPaise > 0) {
      let [cat] = await db
        .select()
        .from(expenseCategories)
        .where(
          and(
            eq(expenseCategories.branchId, input.branchId),
            eq(expenseCategories.name, 'Equipment Maintenance'),
          ),
        )
        .limit(1);

      if (!cat) {
        const [createdCat] = await db
          .insert(expenseCategories)
          .values({
            branchId: input.branchId,
            name: 'Equipment Maintenance',
          })
          .returning();
        cat = createdCat!;
      }

      const [exp] = await db
        .insert(expenses)
        .values({
          branchId: input.branchId,
          categoryId: cat.id,
          amountPaise: input.costPaise,
          description: `${asset.name}: ${input.notes}`,
          expenseDate: new Date().toISOString().slice(0, 10),
          paymentMethod: 'cash',
          createdByUserId: input.actorUserId,
        })
        .returning();
      postedExpenseId = exp!.id;
    }

    const now = new Date();
    const [updated] = await db
      .update(equipmentAssets)
      .set({ status: 'working', lastServicedAt: now, updatedAt: now })
      .where(eq(equipmentAssets.id, asset.id))
      .returning();

    const [log] = await db
      .insert(equipmentServiceLogs)
      .values({
        branchId: input.branchId,
        equipmentId: asset.id,
        logType: 'maintenance',
        notes: input.notes,
        costPaise: input.costPaise,
        postedExpenseId,
        reportedByUserId: input.actorUserId,
      })
      .returning();

    await auditService.record({
      branchId: input.branchId,
      actorUserId: input.actorUserId,
      action: 'equipment.serviced',
      entityType: 'equipment_asset',
      entityId: asset.id,
      afterState: { status: 'working', costPaise: input.costPaise, postedExpenseId },
    });

    return { asset: updated!, log: log!, postedExpenseId };
  },
};
