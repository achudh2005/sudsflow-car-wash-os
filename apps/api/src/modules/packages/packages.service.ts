import { and, asc, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  packagePricesByCategory,
  serviceAddons,
  servicePackages,
} from '../../db/schema/index.js';
import { Errors } from '../../utils/errors.js';
import { auditService } from '../audit/audit.service.js';

export class PackagesService {
  async list(branchId: string) {
    const db = getDb();
    const pkgs = await db
      .select()
      .from(servicePackages)
      .where(eq(servicePackages.branchId, branchId))
      .orderBy(asc(servicePackages.sortOrder));

    const prices = await db.select().from(packagePricesByCategory);
    const priceMap = new Map<string, Array<{ vehicleCategory: string; pricePaise: number }>>();
    for (const p of prices) {
      const arr = priceMap.get(p.packageId) ?? [];
      arr.push({ vehicleCategory: p.vehicleCategory, pricePaise: p.pricePaise });
      priceMap.set(p.packageId, arr);
    }

    const addons = await db
      .select()
      .from(serviceAddons)
      .where(eq(serviceAddons.branchId, branchId));

    return {
      packages: pkgs.map((pkg) => ({
        ...pkg,
        categoryPrices: priceMap.get(pkg.id) ?? [],
      })),
      addons,
    };
  }

  async create(
    branchId: string,
    actorUserId: string,
    input: {
      name: string;
      slug: string;
      description: string;
      includedServices: string[];
      estimatedMinutes: number;
      basePricePaise: number;
      promoPricePaise?: number | null;
      isFeatured?: boolean;
      categoryPrices?: Array<{ vehicleCategory: string; pricePaise: number }>;
    },
  ) {
    const db = getDb();
    const existing = await db
      .select({ id: servicePackages.id })
      .from(servicePackages)
      .where(and(eq(servicePackages.branchId, branchId), eq(servicePackages.slug, input.slug)))
      .limit(1);
    if (existing.length > 0) throw Errors.conflict('A package with this slug already exists');

    const [created] = await db
      .insert(servicePackages)
      .values({
        branchId,
        name: input.name,
        slug: input.slug,
        description: input.description,
        includedServices: input.includedServices,
        estimatedMinutes: input.estimatedMinutes,
        basePricePaise: input.basePricePaise,
        promoPricePaise: input.promoPricePaise ?? null,
        isFeatured: input.isFeatured ?? false,
      })
      .returning();

    if (input.categoryPrices) {
      for (const cp of input.categoryPrices) {
        await db.insert(packagePricesByCategory).values({
          packageId: created!.id,
          vehicleCategory: cp.vehicleCategory,
          pricePaise: cp.pricePaise,
        });
      }
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'PACKAGE_CREATED',
      entityType: 'service_package',
      entityId: created!.id,
      afterState: { name: created!.name, basePricePaise: created!.basePricePaise },
    });

    return created!;
  }

  async update(
    branchId: string,
    actorUserId: string,
    packageId: string,
    input: Partial<{
      name: string;
      description: string;
      includedServices: string[];
      estimatedMinutes: number;
      basePricePaise: number;
      promoPricePaise: number | null;
      isFeatured: boolean;
      isActive: boolean;
      categoryPrices: Array<{ vehicleCategory: string; pricePaise: number }>;
    }>,
  ) {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(servicePackages)
      .where(and(eq(servicePackages.id, packageId), eq(servicePackages.branchId, branchId)))
      .limit(1);
    if (!existing) throw Errors.notFound('Service Package');

    const [updated] = await db
      .update(servicePackages)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.includedServices !== undefined
          ? { includedServices: input.includedServices }
          : {}),
        ...(input.estimatedMinutes !== undefined
          ? { estimatedMinutes: input.estimatedMinutes }
          : {}),
        ...(input.basePricePaise !== undefined ? { basePricePaise: input.basePricePaise } : {}),
        ...(input.promoPricePaise !== undefined
          ? { promoPricePaise: input.promoPricePaise }
          : {}),
        ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(servicePackages.id, packageId), eq(servicePackages.branchId, branchId)))
      .returning();

    if (input.categoryPrices) {
      for (const cp of input.categoryPrices) {
        await db
          .insert(packagePricesByCategory)
          .values({
            packageId,
            vehicleCategory: cp.vehicleCategory,
            pricePaise: cp.pricePaise,
            version: existing.version + 1,
          })
          .onConflictDoUpdate({
            target: [packagePricesByCategory.packageId, packagePricesByCategory.vehicleCategory],
            set: { pricePaise: cp.pricePaise, version: existing.version + 1, updatedAt: new Date() },
          });
      }
    }

    await auditService.record({
      branchId,
      actorUserId,
      action: 'PACKAGE_PRICE_UPDATED',
      entityType: 'service_package',
      entityId: packageId,
      beforeState: { basePricePaise: existing.basePricePaise, version: existing.version },
      afterState: { basePricePaise: updated!.basePricePaise, version: updated!.version },
    });

    return updated!;
  }
}

export const packagesService = new PackagesService();
