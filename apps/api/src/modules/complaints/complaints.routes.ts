import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { PERMISSIONS, resolveComplaintSchema } from '@sudsflow/shared';
import { getDb } from '../../db/index.js';
import { complaints, customers } from '../../db/schema/index.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

export const complaintsRouter = Router();

complaintsRouter.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_READ),
  async (req, res, next) => {
    try {
      const db = getDb();
      const rows = await db
        .select({
          complaint: complaints,
          customerName: customers.fullName,
          customerPhone: customers.phone,
        })
        .from(complaints)
        .innerJoin(customers, eq(complaints.customerId, customers.id))
        .where(eq(complaints.branchId, req.auth!.branchId))
        .orderBy(desc(complaints.createdAt));
      sendSuccess(res, rows);
    } catch (err) {
      next(err);
    }
  },
);

complaintsRouter.put(
  '/:id/resolve',
  authenticate,
  requirePermission(PERMISSIONS.CUSTOMERS_WRITE),
  validateBody(resolveComplaintSchema),
  async (req, res, next) => {
    try {
      const db = getDb();
      const [updated] = await db
        .update(complaints)
        .set({
          status: req.body.status,
          resolutionNotes: req.body.resolutionNotes,
          ...(req.body.assignedToUserId ? { assignedToUserId: req.body.assignedToUserId } : {}),
          ...(req.body.status === 'resolved' ? { resolvedAt: new Date() } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(complaints.id, String(req.params.id)),
            eq(complaints.branchId, req.auth!.branchId),
          ),
        )
        .returning();
      if (!updated) throw Errors.notFound('Complaint');
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);
