import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production', 'demo']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_URL: z.string().url().default('http://localhost:5173'),
  API_URL: z.string().url().default('http://localhost:4000'),
  DATABASE_URL: z.string().min(1).default('pglite://.pglite/sudsflow'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters')
    .default('dev-only-access-secret-key-must-be-changed-in-production-64chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET must be at least 32 characters')
    .default('dev-only-refresh-secret-key-must-be-changed-in-production-64chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECRET: z.string().min(16).default('dev-cookie-secret-change-me'),
  TOTP_ISSUER: z.string().default('SudsFlow'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:4173'),
  DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
  DEFAULT_CURRENCY: z.string().default('INR'),
  DEFAULT_BRANCH_NAME: z.string().default('ABC Car Wash - Pala'),
  WHATSAPP_PROVIDER: z.enum(['mock', 'cloud', 'twilio', 'gupshup']).default('mock'),
  WHATSAPP_CLOUD_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_CLOUD_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_CLOUD_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_CLOUD_APP_SECRET: z.string().optional(),
  EMAIL_PROVIDER: z.enum(['mock', 'ses']).default('mock'),
  EMAIL_FROM: z.string().default('noreply@sudsflow.in'),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === 'production' &&
  (parsed.data.JWT_ACCESS_SECRET.startsWith('dev-only') ||
    parsed.data.JWT_REFRESH_SECRET.startsWith('dev-only'))
) {
  console.error('❌ Refusing to start in production with default JWT secrets.');
  process.exit(1);
}

export const env = parsed.data;
export const corsOrigins = Array.from(
  new Set([
    ...env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]),
);
