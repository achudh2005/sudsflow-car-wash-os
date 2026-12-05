import { z } from 'zod';
import { isValidIndianPlate, isValidPhoneE164, normalizeIndianPlate, normalizePhoneE164 } from '../utils/india.js';

export const uuidSchema = z.string().uuid();

export const indianPlateSchema = z
  .string()
  .min(4, 'Vehicle number is too short')
  .max(16, 'Vehicle number is too long')
  .transform(normalizeIndianPlate)
  .refine(isValidIndianPlate, {
    message: 'Enter a valid Indian registration number (e.g. KL 05 AB 1234 or 22 BH 1234 AA)',
  });

export const phoneE164Schema = z
  .string()
  .min(10, 'Phone number is too short')
  .max(18, 'Phone number is too long')
  .transform((val) => normalizePhoneE164(val))
  .refine(isValidPhoneE164, {
    message: 'Enter a valid mobile number (e.g. +919876543210 or 9876543210)',
  });

export const paiseSchema = z.number().int('Amount must be in integer paise').nonnegative();

export const cursorPaginationSchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  sortBy: z.string().trim().max(64).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: {
    nextCursor?: string | null;
    total?: number;
    requestId?: string;
  };
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    requestId?: string;
  };
}
