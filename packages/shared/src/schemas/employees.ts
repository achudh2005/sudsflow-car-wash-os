import { z } from 'zod';
import { phoneE164Schema, paiseSchema } from './common.js';
import { ALL_PERMISSIONS, ROLE_SLUGS } from '../constants/permissions.js';

const permissionEnum = z.enum(ALL_PERMISSIONS as [string, ...string[]]);

export const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  phone: phoneE164Schema,
  email: z.string().trim().email('Enter a valid email').optional().or(z.literal('')),
  address: z.string().trim().max(300).optional(),
  designation: z.string().trim().min(2).max(80).default('Wash Specialist'),
  roleSlug: z.enum([ROLE_SLUGS.OWNER, ROLE_SLUGS.MANAGER, ROLE_SLUGS.STAFF]).default(ROLE_SLUGS.STAFF),
  baseSalaryPaise: paiseSchema.default(1500000),
  workingShift: z.string().trim().max(60).default('08:30 - 18:30'),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: phoneE164Schema.optional().or(z.literal('')),
  temporaryPassword: z.string().min(8).max(64).optional(),
  customPermissions: z.array(permissionEnum).optional(),
});

export const updateEmployeeSchema = createEmployeeSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const updateEmployeePermissionsSchema = z.object({
  roleSlug: z.enum([ROLE_SLUGS.OWNER, ROLE_SLUGS.MANAGER, ROLE_SLUGS.STAFF]),
  permissions: z.array(permissionEnum),
});

export const resetEmployeePasswordSchema = z.object({
  temporaryPassword: z.string().min(8, 'Temporary password must be at least 8 characters').max(64),
  forcePasswordChange: z.boolean().default(true),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type UpdateEmployeePermissionsInput = z.infer<typeof updateEmployeePermissionsSchema>;
export type ResetEmployeePasswordInput = z.infer<typeof resetEmployeePasswordSchema>;
