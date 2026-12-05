import { z } from 'zod';
import { paiseSchema, uuidSchema } from './common.js';

export const createReminderRuleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  daysAfterWash: z.number().int().min(1).max(365),
  templateKey: z.string().trim().min(2).max(64),
  isMarketing: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .transform((s) => s.toUpperCase()),
  discountType: z.enum(['percentage', 'flat', 'free_addon']),
  discountValue: z.number().int().positive(),
  minBillPaise: paiseSchema.default(0),
  maxUses: z.number().int().positive().nullable().optional(),
  maxUsesPerCustomer: z.number().int().positive().default(1),
  expiresAt: z.string().datetime(),
});

export const redeemCouponSchema = z.object({
  code: z.string().trim().min(3).max(32),
  customerId: uuidSchema,
  orderId: uuidSchema,
  billPaise: paiseSchema,
});

export const createBookingSchema = z.object({
  customerId: uuidSchema,
  vehicleId: uuidSchema.optional(),
  packageId: uuidSchema.optional(),
  scheduledAt: z.string().datetime(),
  notes: z.string().trim().max(300).optional(),
});

export const createSalaryTxSchema = z.object({
  employeeId: uuidSchema,
  monthYear: z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM format'),
  type: z.enum(['salary', 'advance', 'allowance', 'deduction', 'overtime', 'commission']),
  amountPaise: z.number().int().positive(),
  notes: z.string().trim().max(300).optional(),
});

export const createInventoryItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  unit: z.string().trim().min(1).max(24),
  currentStock: z.number().int().nonnegative().default(0),
  minStock: z.number().int().nonnegative().default(5),
  unitCostPaise: paiseSchema.default(0),
});

export const adjustInventorySchema = z.object({
  type: z.enum(['purchase', 'usage', 'wastage', 'adjustment']),
  quantityDelta: z.number().int().refine((n) => n !== 0, 'Delta cannot be zero'),
  unitCostPaise: paiseSchema.optional(),
  notes: z.string().trim().max(300).optional(),
});

export const resolveComplaintSchema = z.object({
  status: z.enum(['in_progress', 'resolved']),
  assignedToUserId: uuidSchema.optional(),
  resolutionNotes: z.string().trim().min(3).max(500),
});
