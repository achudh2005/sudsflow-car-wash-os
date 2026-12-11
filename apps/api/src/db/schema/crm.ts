import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { branches, users } from './core.js';

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerCode: varchar('customer_code', { length: 24 }).notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 20 }).notNull(),
    whatsappNumber: varchar('whatsapp_number', { length: 20 }).notNull(),
    email: varchar('email', { length: 120 }),
    address: text('address'),
    preferredLanguage: varchar('preferred_language', { length: 8 }).default('en').notNull(),
    segment: varchar('segment', { length: 32 }).default('new').notNull(),
    tags: jsonb('tags').$type<string[]>().default([]).notNull(),
    totalVisits: integer('total_visits').default(0).notNull(),
    totalSpentPaise: integer('total_spent_paise').default(0).notNull(),
    lastVisitAt: timestamp('last_visit_at', { withTimezone: true }),
    birthday: date('birthday'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('customers_branch_phone_idx').on(t.branchId, t.phone),
    index('customers_branch_last_visit_idx').on(t.branchId, t.lastVisitAt),
  ],
);

export const customerConsents = pgTable(
  'customer_consents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' })
      .unique(),
    transactionalWhatsapp: boolean('transactional_whatsapp').default(true).notNull(),
    marketingWhatsapp: boolean('marketing_whatsapp').default(true).notNull(),
    marketingOptInAt: timestamp('marketing_opt_in_at', { withTimezone: true }),
    marketingOptOutAt: timestamp('marketing_opt_out_at', { withTimezone: true }),
    consentSource: varchar('consent_source', { length: 40 }).default('check_in').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('customer_consents_customer_idx').on(t.customerId)],
);

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    plateNumber: varchar('plate_number', { length: 20 }).notNull(),
    plateFormatted: varchar('plate_formatted', { length: 28 }).notNull(),
    brand: varchar('brand', { length: 60 }).notNull(),
    model: varchar('model', { length: 80 }).notNull(),
    category: varchar('category', { length: 24 }).notNull(),
    color: varchar('color', { length: 40 }),
    insuranceExpiry: date('insurance_expiry'),
    pucExpiry: date('puc_expiry'),
    serviceDueDate: date('service_due_date'),
    fitnessExpiry: date('fitness_expiry'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('vehicles_branch_plate_idx').on(t.branchId, t.plateNumber),
    index('vehicles_customer_idx').on(t.customerId),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    vehicleId: uuid('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    packageId: uuid('package_id'),
    addonIds: jsonb('addon_ids').$type<string[]>().default([]).notNull(),
    status: varchar('status', { length: 24 }).default('confirmed').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('bookings_branch_scheduled_idx').on(t.branchId, t.scheduledAt)],
);

export const docExpiryReminders = pgTable(
  'doc_expiry_reminders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    docType: varchar('doc_type', { length: 24 }).notNull(),
    dueDate: date('due_date').notNull(),
    daysBefore: integer('days_before').notNull(),
    status: varchar('status', { length: 24 }).default('sent').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('doc_expiry_reminders_lookup_idx').on(t.vehicleId, t.docType, t.dueDate, t.daysBefore),
  ],
);

export const vehicleCareProfiles = pgTable(
  'vehicle_care_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .unique()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    paintType: varchar('paint_type', { length: 32 }).default('standard').notNull(),
    restrictions: jsonb('restrictions').$type<string[]>().default([]).notNull(),
    standingInstructions: text('standing_instructions'),
    isCritical: boolean('is_critical').default(false).notNull(),
    preferredPackageId: uuid('preferred_package_id'),
    preferredAddonIds: jsonb('preferred_addon_ids').$type<string[]>().default([]).notNull(),
    preferredPickupTime: varchar('preferred_pickup_time', { length: 32 }),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('vehicle_care_profiles_branch_idx').on(t.branchId)],
);

export const careProfileAcknowledgements = pgTable(
  'care_profile_acknowledgements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id').notNull(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    acknowledgedByUserId: uuid('acknowledged_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('care_ack_order_user_idx').on(t.orderId, t.acknowledgedByUserId),
  ],
);
