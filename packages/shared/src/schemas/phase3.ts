import { z } from 'zod';
import { paiseSchema, phoneE164Schema, uuidSchema } from './common.js';

export const createInvoiceSchema = z.object({
  applyGst: z.boolean().default(true),
  discountPaise: paiseSchema.default(0),
});

export const recordPaymentSchema = z.object({
  orderId: uuidSchema,
  invoiceId: uuidSchema.optional(),
  amountPaise: z.number().int().positive('Payment amount must be greater than zero'),
  method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'gateway']),
  paymentType: z.enum(['full', 'partial', 'advance']).default('full'),
  referenceNumber: z.string().trim().max(80).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const refundPaymentSchema = z.object({
  amountPaise: z.number().int().positive(),
  reason: z.string().trim().min(3, 'Refund reason is required').max(300),
});

export const createExpenseSchema = z.object({
  categoryName: z.string().trim().min(2).max(80),
  isDirectCost: z.boolean().default(false),
  amountPaise: z.number().int().positive(),
  description: z.string().trim().min(2).max(300),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer']).default('upi'),
  vendor: z.string().trim().max(120).optional(),
  isRecurring: z.boolean().default(false),
});

export const sendWhatsappSchema = z.object({
  customerId: uuidSchema.optional(),
  orderId: uuidSchema.optional(),
  recipientPhone: phoneE164Schema,
  messageType: z.string().trim().min(2).max(40).default('custom'),
  category: z.enum(['utility', 'marketing']).default('utility'),
  body: z.string().trim().min(1).max(1000),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const updateMessageTemplateSchema = z.object({
  bodyTemplate: z.string().trim().min(5).max(1000),
  isEnabled: z.boolean(),
});

export const submitFeedbackSchema = z.object({
  overallRating: z.number().int().min(1).max(5),
  cleaningRating: z.number().int().min(1).max(5).optional(),
  staffRating: z.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(800).optional(),
});
