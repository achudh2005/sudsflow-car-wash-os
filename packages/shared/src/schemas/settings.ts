import { z } from 'zod';
import { phoneE164Schema } from './common.js';

export const openingHoursDaySchema = z.object({
  day: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
  isOpen: z.boolean(),
  openTime: z.string().regex(/^\d{2}:\d{2}$/),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/),
});

export const updateBusinessSettingsSchema = z.object({
  businessName: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(160).optional(),
  phone: phoneE164Schema.optional(),
  whatsappNumber: phoneE164Schema.optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  addressLine1: z.string().trim().max(200).optional(),
  city: z.string().trim().max(80).optional(),
  district: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit Indian pincode').optional(),
  gstin: z
    .string()
    .trim()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Enter a valid 15-character GSTIN')
    .optional()
    .or(z.literal('')),
  upiId: z.string().trim().max(120).optional(),
  googleReviewUrl: z.string().trim().url().optional().or(z.literal('')),
  openingHours: z.array(openingHoursDaySchema).optional(),
  aboutStory: z.string().trim().max(4000).optional(),
  aboutValues: z.array(z.string().trim().max(200)).max(8).optional(),
  holdToConfirmReady: z.boolean().optional(),
  readyUndoDelaySeconds: z.number().int().min(0).max(30).optional(),
  dailyReportTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

export const featureFlagsSchema = z.object({
  plateScanner: z.boolean().default(true),
  smartEta: z.boolean().default(true),
  whatsappQuickReplies: z.boolean().default(true),
  upiPaymentLinks: z.boolean().default(false),
  washReportCard: z.boolean().default(true),
  smartUpsell: z.boolean().default(true),
  thermalPrinter: z.boolean().default(false),
  approvalWorkflows: z.boolean().default(true),
  staffTargets: z.boolean().default(true),
  documentExpiry: z.boolean().default(true),
  careProfile: z.boolean().default(true),
  conciergeBot: z.boolean().default(true),
  virtualQueue: z.boolean().default(true),
  evidenceVault: z.boolean().default(true),
  equipmentTracker: z.boolean().default(true),
  utilityTracker: z.boolean().default(true),
  openingClosingChecklists: z.boolean().default(true),
  sharedDevicePin: z.boolean().default(false),
  demandForecast: z.boolean().default(true),
  flashAutopilot: z.boolean().default(false),
  aiPaintAnalyzer: z.boolean().default(true),
  voiceCheckIn: z.boolean().default(true),
  rainGuarantee: z.boolean().default(true),
  crewTips: z.boolean().default(true),
  washPasses: z.boolean().default(true),
  valetTracker: z.boolean().default(true),
  householdWallet: z.boolean().default(true),
  bayTelemetry: z.boolean().default(true),
  chemicalDosage: z.boolean().default(true),
  shiftSwaps: z.boolean().default(true),
  outdoorGloveMode: z.boolean().default(true),
  evSafetyMode: z.boolean().default(true),
  fleetPortal: z.boolean().default(true),
  ceramicWarranty: z.boolean().default(true),
  dynamicPricing: z.boolean().default(false),
  gstTallyExport: z.boolean().default(true),
  churnRadar: z.boolean().default(true),
  multiBranchBenchmarks: z.boolean().default(true),
  publicEcoBoard: z.boolean().default(true),
});

export type FeatureFlags = z.infer<typeof featureFlagsSchema>;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = featureFlagsSchema.parse({});

export type UpdateBusinessSettingsInput = z.infer<typeof updateBusinessSettingsSchema>;
export type OpeningHoursDay = z.infer<typeof openingHoursDaySchema>;
