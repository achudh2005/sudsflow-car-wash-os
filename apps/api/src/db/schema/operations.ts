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
import { customers, vehicles } from './crm.js';
import { employees } from './workforce.js';

export const servicePackages = pgTable(
  'service_packages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    description: text('description').notNull(),
    includedServices: jsonb('included_services').$type<string[]>().default([]).notNull(),
    estimatedMinutes: integer('estimated_minutes').default(45).notNull(),
    basePricePaise: integer('base_price_paise').notNull(),
    promoPricePaise: integer('promo_price_paise'),
    sortOrder: integer('sort_order').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    version: integer('version').default(1).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('service_packages_branch_slug_idx').on(t.branchId, t.slug)],
);

export const packagePricesByCategory = pgTable(
  'package_prices_by_category',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => servicePackages.id, { onDelete: 'cascade' }),
    vehicleCategory: varchar('vehicle_category', { length: 24 }).notNull(),
    pricePaise: integer('price_paise').notNull(),
    version: integer('version').default(1).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('pkg_cat_price_idx').on(t.packageId, t.vehicleCategory)],
);

export const serviceAddons = pgTable(
  'service_addons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    pricePaise: integer('price_paise').notNull(),
    estimatedMinutes: integer('estimated_minutes').default(15).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('service_addons_branch_idx').on(t.branchId)],
);

export const serviceOrders = pgTable(
  'service_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderNumber: varchar('order_number', { length: 32 }).notNull(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => servicePackages.id, { onDelete: 'restrict' }),
    addonIds: jsonb('addon_ids').$type<string[]>().default([]).notNull(),
    status: varchar('status', { length: 32 }).default('received').notNull(),
    bayNumber: varchar('bay_number', { length: 16 }),
    keyTagNumber: varchar('key_tag_number', { length: 24 }),
    specialInstructions: text('special_instructions'),
    damageNotes: jsonb('damage_notes')
      .$type<Array<{ zone: string; note: string }>>()
      .default([])
      .notNull(),
    valuablesChecklist: jsonb('valuables_checklist').$type<string[]>().default([]).notNull(),
    estimatedReadyAt: timestamp('estimated_ready_at', { withTimezone: true }),
    delayAlertSentAt: timestamp('delay_alert_sent_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    statusToken: varchar('status_token', { length: 64 }).notNull().unique(),
    statusTokenExpiresAt: timestamp('status_token_expires_at', { withTimezone: true }),
    subtotalPaise: integer('subtotal_paise').default(0).notNull(),
    discountPaise: integer('discount_paise').default(0).notNull(),
    taxPaise: integer('tax_paise').default(0).notNull(),
    totalPaise: integer('total_paise').default(0).notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('service_orders_branch_num_idx').on(t.branchId, t.orderNumber),
    index('service_orders_status_created_idx').on(t.branchId, t.status, t.createdAt),
    index('service_orders_customer_idx').on(t.customerId),
  ],
);

export const jobAssignments = pgTable(
  'job_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    roleInJob: varchar('role_in_job', { length: 40 }).default('washer').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('job_assignments_order_emp_idx').on(t.orderId, t.employeeId)],
);

export const jobTasks = pgTable(
  'job_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
    taskName: varchar('task_name', { length: 80 }).notNull(),
    status: varchar('status', { length: 24 }).default('pending').notNull(),
    reworkCount: integer('rework_count').default(0).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('job_tasks_order_idx').on(t.orderId)],
);

export const jobStatusHistory = pgTable(
  'job_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    previousStatus: varchar('previous_status', { length: 32 }),
    newStatus: varchar('new_status', { length: 32 }).notNull(),
    changedByUserId: uuid('changed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    remarks: text('remarks'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('job_status_history_order_idx').on(t.orderId, t.createdAt)],
);

export const vehiclePhotos = pgTable(
  'vehicle_photos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    stage: varchar('stage', { length: 24 }).notNull(),
    storageKey: text('storage_key').notNull(),
    thumbnailKey: text('thumbnail_key'),
    caption: varchar('caption', { length: 160 }),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('vehicle_photos_order_idx').on(t.orderId)],
);

export const qualityChecklistItems = pgTable(
  'quality_checklist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    label: varchar('label', { length: 120 }).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('qc_items_branch_idx').on(t.branchId)],
);

export const qualityInspections = pgTable(
  'quality_inspections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    inspectorUserId: uuid('inspector_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    passed: boolean('passed').notNull(),
    results: jsonb('results')
      .$type<Array<{ itemId: string; label: string; ok: boolean }>>()
      .notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('quality_inspections_order_idx').on(t.orderId)],
);

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull().unique(),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    payload: jsonb('payload').notNull(),
    status: varchar('status', { length: 24 }).default('processed').notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('outbox_events_branch_idx').on(t.branchId)],
);

export const upsellRules = pgTable(
  'upsell_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    addonId: uuid('addon_id')
      .notNull()
      .references(() => serviceAddons.id, { onDelete: 'cascade' }),
    message: varchar('message', { length: 240 }).notNull(),
    minDaysSinceWash: integer('min_days_since_wash').default(0).notNull(),
    vehicleCategory: varchar('vehicle_category', { length: 24 }),
    promoPricePaise: integer('promo_price_paise'),
    cooldownDays: integer('cooldown_days').default(30).notNull(),
    shownCount: integer('shown_count').default(0).notNull(),
    acceptedCount: integer('accepted_count').default(0).notNull(),
    declinedCount: integer('declined_count').default(0).notNull(),
    revenueAddedPaise: integer('revenue_added_paise').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('upsell_rules_branch_idx').on(t.branchId, t.isActive)],
);

export const upsellEvents = pgTable(
  'upsell_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => upsellRules.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    outcome: varchar('outcome', { length: 24 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('upsell_events_customer_idx').on(t.customerId, t.ruleId)],
);

export const virtualQueueTokens = pgTable(
  'virtual_queue_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    tokenNumber: varchar('token_number', { length: 16 }).notNull(),
    plateNumber: varchar('plate_number', { length: 20 }).notNull(),
    plateFormatted: varchar('plate_formatted', { length: 28 }).notNull(),
    phone: varchar('phone', { length: 20 }).notNull(),
    priority: integer('priority').default(0).notNull(),
    positionOrder: integer('position_order').notNull(),
    status: varchar('status', { length: 24 }).default('waiting').notNull(),
    bayNumber: varchar('bay_number', { length: 24 }),
    calledAt: timestamp('called_at', { withTimezone: true }),
    convertedOrderId: uuid('converted_order_id').references(() => serviceOrders.id, {
      onDelete: 'set null',
    }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('virtual_queue_branch_token_idx').on(t.branchId, t.tokenNumber),
    index('virtual_queue_branch_status_idx').on(
      t.branchId,
      t.status,
      t.priority,
      t.positionOrder,
    ),
  ],
);

export const evidenceRecords = pgTable(
  'evidence_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    stage: varchar('stage', { length: 24 }).notNull(),
    angle: varchar('angle', { length: 32 }).notNull(),
    mediaUrl: text('media_url').notNull(),
    sha256Hash: varchar('sha256_hash', { length: 64 }).notNull(),
    capturedByUserId: uuid('captured_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    capturedAt: timestamp('captured_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('evidence_records_order_idx').on(t.orderId, t.stage)],
);

export const evidenceDisputes = pgTable(
  'evidence_disputes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    caseNotes: text('case_notes').notNull(),
    customerAcknowledged: boolean('customer_acknowledged').default(false).notNull(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('evidence_disputes_order_idx').on(t.orderId)],
);

export const shiftChecklistTemplates = pgTable(
  'shift_checklist_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    shiftType: varchar('shift_type', { length: 16 }).notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    dueTime: varchar('due_time', { length: 8 }).default('09:00').notNull(),
    items: jsonb('items')
      .$type<Array<{ id: string; label: string; photoRequired: boolean }>>()
      .default([])
      .notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('shift_checklist_tpl_branch_idx').on(t.branchId, t.shiftType, t.isActive)],
);

export const shiftChecklistSubmissions = pgTable(
  'shift_checklist_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => shiftChecklistTemplates.id, { onDelete: 'cascade' }),
    shiftType: varchar('shift_type', { length: 16 }).notNull(),
    submissionDate: date('submission_date').notNull(),
    submittedByUserId: uuid('submitted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    results: jsonb('results')
      .$type<
        Array<{
          itemId: string;
          label: string;
          status: 'ok' | 'problem';
          photoUrl?: string | null;
          note?: string | null;
        }>
      >()
      .default([])
      .notNull(),
    cashExpectedPaise: integer('cash_expected_paise'),
    cashCountedPaise: integer('cash_counted_paise'),
    ownerComment: text('owner_comment'),
    ownerStatus: varchar('owner_status', { length: 24 }).default('pending_review').notNull(),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('shift_checklist_sub_branch_date_idx').on(t.branchId, t.submissionDate)],
);
