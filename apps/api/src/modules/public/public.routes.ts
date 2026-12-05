import { Router } from 'express';
import { asc, count, eq } from 'drizzle-orm';
import { getDb } from '../../db/index.js';
import {
  branches,
  businessSettings,
  packagePricesByCategory,
  serviceOrders,
  servicePackages,
} from '../../db/schema/index.js';
import { sendSuccess } from '../../utils/response.js';

export const publicRouter = Router();

publicRouter.get('/studio', async (_req, res, next) => {
  try {
    const db = getDb();
    const [branch] = await db.select().from(branches).limit(1);
    if (!branch) {
      sendSuccess(res, {
        businessName: 'SudsFlow Car Wash',
        tagline: "Your car's ready. Without the phone call.",
        packages: [],
        carsWashedCount: 0,
      });
      return;
    }

    const [settings] = await db
      .select({
        businessName: businessSettings.businessName,
        tagline: businessSettings.tagline,
        phone: businessSettings.phone,
        whatsappNumber: businessSettings.whatsappNumber,
        email: businessSettings.email,
        addressLine1: businessSettings.addressLine1,
        city: businessSettings.city,
        district: businessSettings.district,
        state: businessSettings.state,
        pincode: businessSettings.pincode,
        openingHours: businessSettings.openingHours,
        aboutStory: businessSettings.aboutStory,
        aboutValues: businessSettings.aboutValues,
        googleReviewUrl: businessSettings.googleReviewUrl,
      })
      .from(businessSettings)
      .where(eq(businessSettings.branchId, branch.id))
      .limit(1);

    const pkgs = await db
      .select()
      .from(servicePackages)
      .where(eq(servicePackages.branchId, branch.id))
      .orderBy(asc(servicePackages.sortOrder));

    const prices = await db.select().from(packagePricesByCategory);
    const pricesByPkg = new Map<string, Array<{ vehicleCategory: string; pricePaise: number }>>();
    for (const p of prices) {
      const list = pricesByPkg.get(p.packageId) ?? [];
      list.push({ vehicleCategory: p.vehicleCategory, pricePaise: p.pricePaise });
      pricesByPkg.set(p.packageId, list);
    }

    const [washedResult] = await db
      .select({ total: count() })
      .from(serviceOrders)
      .where(eq(serviceOrders.branchId, branch.id));

    sendSuccess(res, {
      ...(settings ?? { businessName: branch.name }),
      carsWashedCount: Number(washedResult?.total ?? 0),
      packages: pkgs
        .filter((p) => p.isActive)
        .map((p) => ({
          ...p,
          categoryPrices: pricesByPkg.get(p.id) ?? [],
        })),
    });
  } catch (err) {
    next(err);
  }
});
