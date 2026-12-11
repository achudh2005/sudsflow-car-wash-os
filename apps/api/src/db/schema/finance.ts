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
import { customers } from './crm.js';
import { serviceOrders } from './operations.js';

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'restrict' })
      .unique(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    financialYear: varchar('financial_year', { length: 16 }).notNull(),
    invoiceNumber: varchar('invoice_number', { length: 40 }).notNull(),
    subtotalPaise: integer('subtotal_paise').notNull(),
    discountPaise: integer('discount_paise').default(0).notNull(),
    cgstPaise: integer('cgst_paise').default(0).notNull(),
    sgstPaise: integer('sgst_paise').default(0).notNull(),
    totalPaise: integer('total_paise').notNull(),
    paidPaise: integer('paid_paise').default(0).notNull(),
    status: varchar('status', { length: 24 }).default('unpaid').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('invoices_branch_fy_num_idx').on(t.branchId, t.financialYear, t.invoiceNumber),
    index('invoices_customer_idx').on(t.customerId),
  ],
);

export const invoiceItems = pgTable(
  'invoice_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    description: varchar('description', { length: 160 }).notNull(),
    quantity: integer('quantity').default(1).notNull(),
    unitPricePaise: integer('unit_price_paise').notNull(),
    totalPaise: integer('total_paise').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('invoice_items_invoice_idx').on(t.invoiceId)],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    amountPaise: integer('amount_paise').notNull(),
    method: varchar('method', { length: 24 }).notNull(),
    paymentType: varchar('payment_type', { length: 24 }).default('full').notNull(),
    referenceNumber: varchar('reference_number', { length: 80 }),
    status: varchar('status', { length: 24 }).default('completed').notNull(),
    receivedByUserId: uuid('received_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    paidAt: timestamp('paid_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('payments_branch_paid_idx').on(t.branchId, t.paidAt),
    index('payments_order_idx').on(t.orderId),
  ],
);

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'restrict' }),
    amountPaise: integer('amount_paise').notNull(),
    reason: text('reason').notNull(),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    refundedAt: timestamp('refunded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('refunds_payment_idx').on(t.paymentId)],
);

export const expenseCategories = pgTable(
  'expense_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 80 }).notNull(),
    isDirectCost: boolean('is_direct_cost').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('expense_cat_branch_name_idx').on(t.branchId, t.name)],
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => expenseCategories.id, { onDelete: 'restrict' }),
    amountPaise: integer('amount_paise').notNull(),
    description: text('description').notNull(),
    expenseDate: date('expense_date').notNull(),
    paymentMethod: varchar('payment_method', { length: 24 }).notNull(),
    vendor: varchar('vendor', { length: 120 }),
    receiptUrl: text('receipt_url'),
    isRecurring: boolean('is_recurring').default(false).notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('expenses_branch_date_idx').on(t.branchId, t.expenseDate)],
);

export const cashDrawerSessions = pgTable(
  'cash_drawer_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    openedByUserId: uuid('opened_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    closedByUserId: uuid('closed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    openingFloatPaise: integer('opening_float_paise').notNull(),
    expectedCashPaise: integer('expected_cash_paise'),
    countedCashPaise: integer('counted_cash_paise'),
    variancePaise: integer('variance_paise'),
    status: varchar('status', { length: 24 }).default('open').notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }).defaultNow().notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [index('cash_drawer_branch_idx').on(t.branchId)],
);

export const paymentLinks = pgTable(
  'payment_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 24 }).default('mock').notNull(),
    providerLinkId: varchar('provider_link_id', { length: 120 }).notNull().unique(),
    shortUrl: text('short_url').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    feePaise: integer('fee_paise').default(0).notNull(),
    status: varchar('status', { length: 24 }).default('created').notNull(),
    webhookEventId: varchar('webhook_event_id', { length: 120 }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('payment_links_branch_status_idx').on(t.branchId, t.status)],
);

export const approvalRequests = pgTable(
  'approval_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requestType: varchar('request_type', { length: 32 }).notNull(),
    entityType: varchar('entity_type', { length: 32 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    amountPaise: integer('amount_paise').default(0).notNull(),
    discountPercent: integer('discount_percent').default(0).notNull(),
    reason: text('reason').notNull(),
    status: varchar('status', { length: 24 }).default('pending').notNull(),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decisionNote: text('decision_note'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('approval_requests_branch_status_idx').on(t.branchId, t.status)],
);

export const integrityAlerts = pgTable(
  'integrity_alerts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    alertType: varchar('alert_type', { length: 48 }).notNull(),
    severity: varchar('severity', { length: 16 }).default('medium').notNull(),
    subjectUserId: uuid('subject_user_id').references(() => users.id, { onDelete: 'set null' }),
    summary: text('summary').notNull(),
    evidence: jsonb('evidence').$type<Record<string, unknown>>().default({}).notNull(),
    status: varchar('status', { length: 24 }).default('open').notNull(),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewNote: text('review_note'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('integrity_alerts_branch_status_idx').on(t.branchId, t.status)],
);

export const utilityReadings = pgTable(
  'utility_readings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    readingDate: date('reading_date').notNull(),
    readingType: varchar('reading_type', { length: 32 }).notNull(),
    meterValue: integer('meter_value'),
    deltaUnits: integer('delta_units').default(0).notNull(),
    unitRatePaise: integer('unit_rate_paise').default(0).notNull(),
    totalCostPaise: integer('total_cost_paise').default(0).notNull(),
    photoUrl: text('photo_url'),
    notes: text('notes'),
    recordedByUserId: uuid('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('utility_readings_branch_date_idx').on(t.branchId, t.readingDate)],
);
