import { Router } from 'express';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { buildUpiUri, submitFeedbackSchema } from '@sudsflow/shared';
import { docExpiryService } from '../vehicles/doc-expiry.service.js';
import { careProfileService } from '../vehicles/care-profile.service.js';
import { getDb } from '../../db/index.js';
import {
  businessSettings,
  complaints,
  customers,
  feedback,
  invoices,
  jobStatusHistory,
  qualityInspections,
  serviceOrders,
  servicePackages,
  vehiclePhotos,
  vehicles,
} from '../../db/schema/index.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { notificationsService } from '../notifications/notifications.service.js';

export const customerStatusRouter = Router();

customerStatusRouter.get('/status/:token', async (req, res, next) => {
  try {
    const db = getDb();
    const token = String(req.params.token);

    const [row] = await db
      .select({
        order: serviceOrders,
        customerFirstName: customers.fullName,
        preferredLanguage: customers.preferredLanguage,
        totalVisits: customers.totalVisits,
        plateFormatted: vehicles.plateFormatted,
        vehicleBrand: vehicles.brand,
        vehicleModel: vehicles.model,
        vehicleCategory: vehicles.category,
        packageName: servicePackages.name,
      })
      .from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customerId, customers.id))
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .innerJoin(servicePackages, eq(serviceOrders.packageId, servicePackages.id))
      .where(eq(serviceOrders.statusToken, token))
      .limit(1);

    if (!row) throw Errors.notFound('Status link');
    if (row.order.statusTokenExpiresAt && row.order.statusTokenExpiresAt < new Date()) {
      throw Errors.validation('This status link has expired');
    }

    const history = await db
      .select({
        newStatus: jobStatusHistory.newStatus,
        remarks: jobStatusHistory.remarks,
        createdAt: jobStatusHistory.createdAt,
      })
      .from(jobStatusHistory)
      .where(eq(jobStatusHistory.orderId, row.order.id))
      .orderBy(desc(jobStatusHistory.createdAt));

    const [invoice] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.orderId, row.order.id))
      .limit(1);

    const [settings] = await db
      .select({
        businessName: businessSettings.businessName,
        phone: businessSettings.phone,
        whatsappNumber: businessSettings.whatsappNumber,
        upiId: businessSettings.upiId,
        googleReviewUrl: businessSettings.googleReviewUrl,
      })
      .from(businessSettings)
      .where(eq(businessSettings.branchId, row.order.branchId))
      .limit(1);

    const [existingFeedback] = await db
      .select()
      .from(feedback)
      .where(eq(feedback.orderId, row.order.id))
      .limit(1);

    const totalPaise = invoice?.totalPaise ?? row.order.totalPaise;
    const paidPaise = invoice?.paidPaise ?? 0;
    const duePaise = Math.max(0, totalPaise - paidPaise);
    const upiUri =
      settings?.upiId && duePaise > 0
        ? buildUpiUri({
            upiId: settings.upiId,
            payeeName: settings.businessName,
            amountPaise: duePaise,
            transactionNote: invoice?.invoiceNumber ?? row.order.orderNumber,
          })
        : null;

    // Only expose non-sensitive customer-first-name & vehicle info for this order
    sendSuccess(res, {
      orderNumber: row.order.orderNumber,
      status: row.order.status,
      bayNumber: row.order.bayNumber,
      estimatedReadyAt: row.order.estimatedReadyAt,
      customerFirstName: row.customerFirstName.split(' ')[0],
      preferredLanguage: row.preferredLanguage,
      totalVisits: row.totalVisits,
      plateFormatted: row.plateFormatted,
      vehicleBrand: row.vehicleBrand,
      vehicleModel: row.vehicleModel,
      vehicleCategory: row.vehicleCategory,
      packageName: row.packageName,
      totalPaise,
      paidPaise,
      duePaise,
      invoiceNumber: invoice?.invoiceNumber ?? null,
      upiUri,
      business: settings,
      history,
      feedbackSubmitted: Boolean(existingFeedback),
    });
  } catch (err) {
    next(err);
  }
});

customerStatusRouter.post(
  '/status/:token/feedback',
  validateBody(submitFeedbackSchema),
  async (req, res, next) => {
    try {
      const db = getDb();
      const token = String(req.params.token);
      const [order] = await db
        .select()
        .from(serviceOrders)
        .where(eq(serviceOrders.statusToken, token))
        .limit(1);
      if (!order) throw Errors.notFound('Order');

      const routedToGoogle = req.body.overallRating >= 4;
      const [fb] = await db
        .insert(feedback)
        .values({
          branchId: order.branchId,
          orderId: order.id,
          customerId: order.customerId,
          overallRating: req.body.overallRating,
          cleaningRating: req.body.cleaningRating ?? null,
          staffRating: req.body.staffRating ?? null,
          comment: req.body.comment ?? null,
          routedToGoogle,
        })
        .returning();

      if (!routedToGoogle) {
        await db.insert(complaints).values({
          branchId: order.branchId,
          feedbackId: fb!.id,
          customerId: order.customerId,
          summary: req.body.comment || `Low rating (${req.body.overallRating}/5) on ${order.orderNumber}`,
        });
        await notificationsService.notifyOwners(order.branchId, {
          type: 'low_rating_alert',
          title: `Low Rating Alert (${req.body.overallRating}/5)`,
          body: `Order ${order.orderNumber} needs follow-up`,
          metadata: { orderId: order.id, feedbackId: fb!.id },
        });
      }

      const [settings] = await db
        .select({ googleReviewUrl: businessSettings.googleReviewUrl })
        .from(businessSettings)
        .where(eq(businessSettings.branchId, order.branchId))
        .limit(1);

      sendSuccess(res, {
        feedback: fb!,
        routedToGoogle,
        googleReviewUrl: routedToGoogle ? settings?.googleReviewUrl ?? null : null,
      }, 201);
    } catch (err) {
      next(err);
    }
  },
);

function maskPlate(plateFormatted: string): string {
  const parts = plateFormatted.split(' ');
  if (parts.length >= 4) {
    return `${parts[0]} ${parts[1]} •• ${parts[parts.length - 1]}`;
  }
  return plateFormatted.length > 4
    ? `${plateFormatted.slice(0, 2)}••${plateFormatted.slice(-2)}`
    : '••••';
}

customerStatusRouter.get('/report-card/:token', async (req, res, next) => {
  try {
    const db = getDb();
    const token = String(req.params.token);

    const [row] = await db
      .select({
        order: serviceOrders,
        customerFirstName: customers.fullName,
        preferredLanguage: customers.preferredLanguage,
        totalVisits: customers.totalVisits,
        plateFormatted: vehicles.plateFormatted,
        vehicleBrand: vehicles.brand,
        vehicleModel: vehicles.model,
        vehicleCategory: vehicles.category,
        packageName: servicePackages.name,
        includedServices: servicePackages.includedServices,
      })
      .from(serviceOrders)
      .innerJoin(customers, eq(serviceOrders.customerId, customers.id))
      .innerJoin(vehicles, eq(serviceOrders.vehicleId, vehicles.id))
      .innerJoin(servicePackages, eq(serviceOrders.packageId, servicePackages.id))
      .where(eq(serviceOrders.statusToken, token))
      .limit(1);

    if (!row) throw Errors.notFound('Report card');
    if (row.order.statusTokenExpiresAt && row.order.statusTokenExpiresAt < new Date()) {
      res.status(410).json({
        success: false,
        error: { code: 'ERR_EXPIRED', message: 'This Digital Wash Report Card link has expired.' },
      });
      return;
    }

    const [qc] = await db
      .select({
        passed: qualityInspections.passed,
        items: qualityInspections.results,
        notes: qualityInspections.notes,
        inspectedAt: qualityInspections.createdAt,
      })
      .from(qualityInspections)
      .where(eq(qualityInspections.orderId, row.order.id))
      .orderBy(desc(qualityInspections.createdAt))
      .limit(1);

    const photos = await db
      .select({
        id: vehiclePhotos.id,
        stage: vehiclePhotos.stage,
        url: vehiclePhotos.storageKey,
        caption: vehiclePhotos.caption,
      })
      .from(vehiclePhotos)
      .where(eq(vehiclePhotos.orderId, row.order.id));

    const [settings] = await db
      .select({
        businessName: businessSettings.businessName,
        googleReviewUrl: businessSettings.googleReviewUrl,
      })
      .from(businessSettings)
      .where(eq(businessSettings.branchId, row.order.branchId))
      .limit(1);

    const endMs = (row.order.completedAt ?? row.order.deliveredAt ?? new Date()).getTime();
    const durationMinutes = Math.max(
      1,
      Math.round((endMs - row.order.createdAt.getTime()) / 60_000),
    );

    sendSuccess(res, {
      orderNumber: row.order.orderNumber,
      customerFirstName: row.customerFirstName.split(' ')[0],
      preferredLanguage: row.preferredLanguage,
      washCount: row.totalVisits,
      maskedPlate: maskPlate(row.plateFormatted),
      vehicle: {
        brand: row.vehicleBrand,
        model: row.vehicleModel,
        category: row.vehicleCategory,
      },
      packageName: row.packageName,
      includedServices: row.includedServices,
      durationMinutes,
      qualityCheck: qc ?? null,
      photos,
      studioName: settings?.businessName ?? 'SudsFlow Car Wash Studio',
      googleReviewUrl: settings?.googleReviewUrl ?? null,
    });
  } catch (err) {
    next(err);
  }
});

const publicDocDatesSchema = z.object({
  insuranceExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  pucExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  serviceDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  fitnessExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

customerStatusRouter.put(
  '/status/:token/documents',
  validateBody(publicDocDatesSchema),
  async (req, res, next) => {
    try {
      const db = getDb();
      const token = String(req.params.token);
      const [order] = await db
        .select()
        .from(serviceOrders)
        .where(eq(serviceOrders.statusToken, token))
        .limit(1);
      if (!order) throw Errors.notFound('Order');

      const updated = await docExpiryService.updateDocumentDates({
        vehicleId: order.vehicleId,
        branchId: order.branchId,
        dates: req.body,
      });

      sendSuccess(res, {
        insuranceExpiry: updated.insuranceExpiry,
        pucExpiry: updated.pucExpiry,
        serviceDueDate: updated.serviceDueDate,
        fitnessExpiry: updated.fitnessExpiry,
      });
    } catch (err) {
      next(err);
    }
  },
);

const publicCareProfileSchema = z.object({
  paintType: z.enum(['standard', 'matte', 'ceramic_coated', 'wrapped', 'vintage']).optional(),
  restrictions: z.array(z.string().trim().max(80)).max(20).optional(),
  standingInstructions: z.string().trim().max(1000).nullable().optional(),
  preferredPackageId: z.string().uuid().nullable().optional(),
  preferredPickupTime: z.string().trim().max(32).nullable().optional(),
});

customerStatusRouter.get('/status/:token/garage', async (req, res, next) => {
  try {
    const garage = await careProfileService.getGarageByToken(String(req.params.token));
    sendSuccess(res, garage);
  } catch (err) {
    next(err);
  }
});

customerStatusRouter.put(
  '/status/:token/garage/:vehicleId',
  validateBody(publicCareProfileSchema),
  async (req, res, next) => {
    try {
      const updated = await careProfileService.updateGarageVehicleByToken({
        token: String(req.params.token),
        vehicleId: String(req.params.vehicleId),
        data: req.body,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

customerStatusRouter.post(
  '/status/:token/garage/:vehicleId/rebook',
  async (req, res, next) => {
    try {
      const booking = await careProfileService.rebookFromGarage({
        token: String(req.params.token),
        vehicleId: String(req.params.vehicleId),
        scheduledAt:
          typeof req.body?.scheduledAt === 'string' ? req.body.scheduledAt : undefined,
      });
      sendSuccess(res, booking, 201);
    } catch (err) {
      next(err);
    }
  },
);
