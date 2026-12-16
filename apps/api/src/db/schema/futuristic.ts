import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { branches, users } from './core.js';
import { customers, vehicles } from './crm.js';
import { serviceOrders } from './operations.js';

export const crewTips = pgTable(
  'crew_tips',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    amountPaise: integer('amount_paise').notNull(),
    message: text('message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('crew_tips_order_idx').on(t.orderId)],
);

export const washPasses = pgTable(
  'wash_passes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    planName: varchar('plan_name', { length: 80 }).notNull(),
    totalWashes: integer('total_washes').notNull(),
    remainingWashes: integer('remaining_washes').notNull(),
    passCode: varchar('pass_code', { length: 32 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('wash_passes_cust_idx').on(t.customerId)],
);

export const valetTrips = pgTable(
  'valet_trips',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    tripType: varchar('trip_type', { length: 16 }).notNull(),
    driverName: varchar('driver_name', { length: 80 }).notNull(),
    pickupAddress: text('pickup_address').notNull(),
    handoverOtp: varchar('handover_otp', { length: 8 }).notNull(),
    status: varchar('status', { length: 24 }).default('dispatched').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('valet_trips_order_idx').on(t.orderId)],
);

export const householdWallets = pgTable('household_wallets', {
  id: uuid('id').defaultRandom().primaryKey(),
  branchId: uuid('branch_id')
    .notNull()
    .references(() => branches.id, { onDelete: 'restrict' }),
  customerId: uuid('customer_id')
    .notNull()
    .unique()
    .references(() => customers.id, { onDelete: 'cascade' }),
  balancePaise: integer('balance_paise').default(0).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const bayTelemetry = pgTable(
  'bay_telemetry',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    bayNumber: varchar('bay_number', { length: 24 }).notNull(),
    waterPsi: integer('water_psi').notNull(),
    foamRatioPct: integer('foam_ratio_pct').notNull(),
    powerKwX10: integer('power_kw_x10').notNull(),
    alertTriggered: boolean('alert_triggered').default(false).notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('bay_telemetry_branch_idx').on(t.branchId, t.bayNumber)],
);

export const shiftSwaps = pgTable(
  'shift_swaps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    requesterUserId: uuid('requester_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    claimedByUserId: uuid('claimed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    shiftDate: date('shift_date').notNull(),
    reason: text('reason').notNull(),
    status: varchar('status', { length: 24 }).default('open').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('shift_swaps_branch_idx').on(t.branchId, t.status)],
);

export const keyRackSlots = pgTable(
  'key_rack_slots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    slotCode: varchar('slot_code', { length: 16 }).notNull(),
    orderId: uuid('order_id').references(() => serviceOrders.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('key_rack_branch_slot_idx').on(t.branchId, t.slotCode)],
);

export const fleetAccounts = pgTable(
  'fleet_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    companyName: varchar('company_name', { length: 120 }).notNull(),
    gstin: varchar('gstin', { length: 24 }),
    contactPhone: varchar('contact_phone', { length: 20 }).notNull(),
    monthlyCreditLimitPaise: integer('monthly_credit_limit_paise').default(500000).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('fleet_accounts_branch_idx').on(t.branchId)],
);

export const coatingWarranties = pgTable(
  'coating_warranties',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    packageName: varchar('package_name', { length: 120 }).notNull(),
    years: integer('years').default(3).notNull(),
    certificateCode: varchar('certificate_code', { length: 32 }).notNull().unique(),
    nextInspectionDate: date('next_inspection_date').notNull(),
    expiresAt: date('expires_at').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('coating_warranties_veh_idx').on(t.vehicleId)],
);

export const partnerVouchers = pgTable('partner_vouchers', {
  id: uuid('id').defaultRandom().primaryKey(),
  branchId: uuid('branch_id')
    .notNull()
    .references(() => branches.id, { onDelete: 'restrict' }),
  partnerName: varchar('partner_name', { length: 80 }).notNull(),
  offerTitle: varchar('offer_title', { length: 120 }).notNull(),
  voucherCode: varchar('voucher_code', { length: 32 }).notNull().unique(),
  isRedeemed: boolean('is_redeemed').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
