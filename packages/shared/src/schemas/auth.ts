import { z } from 'zod';

export const passwordPolicySchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be under 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or phone number'),
  password: z.string().min(1, 'Password is required'),
  totpCode: z.string().trim().length(6).regex(/^\d{6}$/).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordPolicySchema,
});

export const forgotPasswordRequestSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your registered email or phone'),
  channel: z.enum(['whatsapp', 'email']).default('whatsapp'),
});

export const forgotPasswordResetSchema = z.object({
  identifier: z.string().trim().min(3),
  otp: z.string().trim().length(6).regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  newPassword: passwordPolicySchema,
});

export const totpVerifySchema = z.object({
  code: z.string().trim().length(6).regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordRequestInput = z.infer<typeof forgotPasswordRequestSchema>;
export type ForgotPasswordResetInput = z.infer<typeof forgotPasswordResetSchema>;
export type TotpVerifyInput = z.infer<typeof totpVerifySchema>;
