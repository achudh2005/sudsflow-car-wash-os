import { Router } from 'express';
import { z } from 'zod';
import { count, eq } from 'drizzle-orm';
import { PERMISSIONS } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import { branches, serviceOrders } from '../../db/schema/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';

export const branchesRouter = Router();

const createBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(24).transform((s) => s.toUpperCase()),
  city: z.string().trim().min(2).max(80).default('Kottayam'),
  phone: z.string().trim().max(20).optional(),
});

branchesRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_READ),
  async (_req, res, next) => {
    try {
      const db = getDb();
      const list = await db.select().from(branches);
      sendSuccess(res, list);
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(createBranchSchema),
  async (req, res, next) => {
    try {
      const db = getDb();
      const [created] = await db.insert(branches).values(req.body).returning();
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  },
);

branchesRouter.get(
  '/consolidated',
  authenticate,
  requirePermission(PERMISSIONS.FINANCE_REPORTS),
  async (_req, res, next) => {
    try {
      const db = getDb();
      const allBranches = await db.select().from(branches);
      const summary = [];
      for (const b of allBranches) {
        const [ord] = await db
          .select({ total: count() })
          .from(serviceOrders)
          .where(eq(serviceOrders.branchId, b.id));
        summary.push({
          branchId: b.id,
          name: b.name,
          code: b.code,
          city: b.city,
          totalOrders: Number(ord?.total ?? 0),
        });
      }
      sendSuccess(res, summary);
    } catch (err) {
      next(err);
    }
  },
);
