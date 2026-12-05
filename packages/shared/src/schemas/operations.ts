import { z } from 'zod';
import { ORDER_STATUS, VEHICLE_CATEGORIES } from '../constants/orders.js';
import { indianPlateSchema, paiseSchema, phoneE164Schema, uuidSchema } from './common.js';

const vehicleCategoryEnum = z.enum(VEHICLE_CATEGORIES);
const orderStatusEnum = z.enum([
  ORDER_STATUS.RECEIVED,
  ORDER_STATUS.WAITING,
  ORDER_STATUS.WASHING_STARTED,
  ORDER_STATUS.EXTERIOR_CLEANING,
  ORDER_STATUS.INTERIOR_CLEANING,
  ORDER_STATUS.WASHING_COMPLETED,
  ORDER_STATUS.QUALITY_CHECK,
  ORDER_STATUS.READY_FOR_PICKUP,
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.ON_HOLD,
  ORDER_STATUS.CANCELLED,
]);

export const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2, 'Customer name is required').max(120),
  phone: phoneE164Schema,
  whatsappNumber: phoneE164Schema.optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  address: z.string().trim().max(300).optional(),
  preferredLanguage: z.enum(['en', 'ml']).default('en'),
  notes: z.string().trim().max(500).optional(),
  marketingConsent: z.boolean().default(true),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const createVehicleSchema = z.object({
  customerId: uuidSchema,
  plateNumber: indianPlateSchema,
  brand: z.string().trim().min(1, 'Brand is required').max(60),
  model: z.string().trim().min(1, 'Model is required').max(80),
  category: vehicleCategoryEnum,
  color: z.string().trim().max(40).optional(),
  insuranceExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  pucExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional(),
});

export const updateVehicleSchema = createVehicleSchema.omit({ customerId: true }).partial();

export const createPackageSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(5).max(500),
  includedServices: z.array(z.string().trim().min(1)).default([]),
  estimatedMinutes: z.number().int().min(10).max(600).default(45),
  basePricePaise: paiseSchema,
  promoPricePaise: paiseSchema.nullable().optional(),
  isFeatured: z.boolean().default(false),
  categoryPrices: z
    .array(
      z.object({
        vehicleCategory: vehicleCategoryEnum,
        pricePaise: paiseSchema,
      }),
    )
    .optional(),
});

export const updatePackageSchema = createPackageSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const quickCheckInOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
  plateNumber: indianPlateSchema,
  customerId: uuidSchema.optional(),
  customerName: z.string().trim().min(2).max(120).optional(),
  customerPhone: phoneE164Schema.optional(),
  preferredLanguage: z.enum(['en', 'ml']).default('en'),
  brand: z.string().trim().min(1).max(60).optional(),
  model: z.string().trim().min(1).max(80).optional(),
  category: vehicleCategoryEnum.default('hatchback'),
  color: z.string().trim().max(40).optional(),
  packageId: uuidSchema,
  addonIds: z.array(uuidSchema).default([]),
  bayNumber: z.string().trim().max(16).optional(),
  keyTagNumber: z.string().trim().max(24).optional(),
  specialInstructions: z.string().trim().max(500).optional(),
  damageNotes: z
    .array(z.object({ zone: z.string().trim().min(1), note: z.string().trim().min(1) }))
    .default([]),
  valuablesChecklist: z.array(z.string().trim().min(1)).default([]),
});

export const updateOrderStatusSchema = z.object({
  status: orderStatusEnum,
  bayNumber: z.string().trim().max(16).optional(),
  remarks: z.string().trim().max(500).optional(),
  overrideQc: z.boolean().optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const assignOrderEmployeesSchema = z.object({
  assignments: z
    .array(
      z.object({
        employeeId: uuidSchema,
        roleInJob: z.string().trim().min(1).max(40).default('washer'),
        taskName: z.string().trim().min(1).max(80).default('Exterior & Interior Wash'),
      }),
    )
    .min(1, 'Select at least one employee'),
});

export const submitQualityCheckSchema = z.object({
  passed: z.boolean(),
  returnToStage: z.enum([ORDER_STATUS.EXTERIOR_CLEANING, ORDER_STATUS.INTERIOR_CLEANING]).optional(),
  results: z.array(
    z.object({
      itemId: z.string(),
      label: z.string(),
      ok: z.boolean(),
    }),
  ),
  notes: z.string().trim().max(500).optional(),
});

export const deliverOrderSchema = z.object({
  collectedBy: z.string().trim().min(2).max(120).optional(),
  verificationDigits: z.string().trim().max(10).optional(),
  remarks: z.string().trim().max(500).optional(),
});

export const createLeaveRequestSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3).max(500),
});

export const reviewLeaveRequestSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});

export const correctAttendanceSchema = z.object({
  checkInAt: z.string().datetime().optional(),
  checkOutAt: z.string().datetime().optional(),
  status: z.enum(['present', 'absent', 'half_day', 'leave']).optional(),
  breakMinutes: z.number().int().min(0).max(240).optional(),
  notes: z.string().trim().min(3, 'Correction reason is required').max(300),
});

export const outboxSyncSchema = z.object({
  events: z
    .array(
      z.object({
        idempotencyKey: z.string().min(4).max(120),
        eventType: z.enum(['order:check_in', 'order:status_update']),
        payload: z.record(z.unknown()),
        clientTimestamp: z.string().datetime(),
      }),
    )
    .max(50),
});

export type QuickCheckInOrderInput = z.infer<typeof quickCheckInOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type AssignOrderEmployeesInput = z.infer<typeof assignOrderEmployeesSchema>;
export type SubmitQualityCheckInput = z.infer<typeof submitQualityCheckSchema>;
export type DeliverOrderInput = z.infer<typeof deliverOrderSchema>;
export type OutboxSyncInput = z.infer<typeof outboxSyncSchema>;
