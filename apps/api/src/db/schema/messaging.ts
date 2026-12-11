import {
  boolean,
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

export const messageTemplates = pgTable(
  'message_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    key: varchar('key', { length: 64 }).notNull(),
    category: varchar('category', { length: 24 }).notNull(),
    language: varchar('language', { length: 8 }).default('en').notNull(),
    bodyTemplate: text('body_template').notNull(),
    providerTemplateName: varchar('provider_template_name', { length: 120 }),
    approvalStatus: varchar('approval_status', { length: 24 }).default('approved').notNull(),
    isEnabled: boolean('is_enabled').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('msg_templates_branch_key_lang_idx').on(t.branchId, t.key, t.language)],
);

export const whatsappLogs = pgTable(
  'whatsapp_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    orderId: uuid('order_id').references(() => serviceOrders.id, { onDelete: 'set null' }),
    recipientPhone: varchar('recipient_phone', { length: 20 }).notNull(),
    messageType: varchar('message_type', { length: 40 }).notNull(),
    category: varchar('category', { length: 24 }).notNull(),
    body: text('body').notNull(),
    provider: varchar('provider', { length: 24 }).notNull(),
    providerMessageId: varchar('provider_message_id', { length: 120 }),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).unique(),
    status: varchar('status', { length: 24 }).default('queued').notNull(),
    failureReason: text('failure_reason'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('whatsapp_logs_branch_created_idx').on(t.branchId, t.createdAt),
    index('whatsapp_logs_provider_id_idx').on(t.providerMessageId),
  ],
);

export const reminderRules = pgTable(
  'reminder_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 80 }).notNull(),
    daysAfterWash: integer('days_after_wash').notNull(),
    templateKey: varchar('template_key', { length: 64 }).notNull(),
    isMarketing: boolean('is_marketing').default(true).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('reminder_rules_branch_idx').on(t.branchId)],
);

export const reminderJobs = pgTable(
  'reminder_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    ruleId: uuid('rule_id')
      .notNull()
      .references(() => reminderRules.id, { onDelete: 'cascade' }),
    completedOrderId: uuid('completed_order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }).notNull(),
    status: varchar('status', { length: 24 }).default('scheduled').notNull(),
    cancelledReason: text('cancelled_reason'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('reminder_jobs_unique_idx').on(t.customerId, t.ruleId, t.completedOrderId),
    index('reminder_jobs_scheduled_idx').on(t.status, t.scheduledFor),
  ],
);

export const feedback = pgTable(
  'feedback',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' })
      .unique(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    overallRating: integer('overall_rating').notNull(),
    cleaningRating: integer('cleaning_rating'),
    staffRating: integer('staff_rating'),
    comment: text('comment'),
    routedToGoogle: boolean('routed_to_google').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('feedback_branch_idx').on(t.branchId)],
);

export const complaints = pgTable(
  'complaints',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    feedbackId: uuid('feedback_id').references(() => feedback.id, { onDelete: 'set null' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    assignedToUserId: uuid('assigned_to_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    status: varchar('status', { length: 24 }).default('open').notNull(),
    summary: text('summary').notNull(),
    resolutionNotes: text('resolution_notes'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('complaints_branch_status_idx').on(t.branchId, t.status)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 48 }).notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    body: text('body').notNull(),
    metadata: jsonb('metadata'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('notifications_user_read_idx').on(t.userId, t.isRead)],
);

export const whatsappQuickReplyEvents = pgTable(
  'whatsapp_quick_reply_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    action: varchar('action', { length: 32 }).notNull(),
    payloadHash: varchar('payload_hash', { length: 128 }).notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('wa_qr_branch_action_idx').on(t.branchId, t.action)],
);

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' })
      .unique(),
    inAppEnabled: boolean('in_app_enabled').default(true).notNull(),
    emailEnabled: boolean('email_enabled').default(false).notNull(),
    whatsappEnabled: boolean('whatsapp_enabled').default(false).notNull(),
    mutedTypes: jsonb('muted_types').$type<string[]>().default([]).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('notif_prefs_user_idx').on(t.userId)],
);

export const conciergeSessions = pgTable(
  'concierge_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    phone: varchar('phone', { length: 20 }).notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    language: varchar('language', { length: 8 }).default('en').notNull(),
    state: varchar('state', { length: 32 }).default('menu').notNull(),
    draftBooking: jsonb('draft_booking').$type<Record<string, unknown>>().default({}).notNull(),
    unknownStreak: integer('unknown_streak').default(0).notNull(),
    handoffRequestedAt: timestamp('handoff_requested_at', { withTimezone: true }),
    botPausedUntil: timestamp('bot_paused_until', { withTimezone: true }),
    lastInboundAt: timestamp('last_inbound_at', { withTimezone: true }).defaultNow().notNull(),
    blockedUntil: timestamp('blocked_until', { withTimezone: true }),
    resolvedWithoutHuman: boolean('resolved_without_human').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('concierge_sessions_branch_phone_idx').on(t.branchId, t.phone)],
);

export const conciergeEvents = pgTable(
  'concierge_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => conciergeSessions.id, { onDelete: 'cascade' }),
    intent: varchar('intent', { length: 32 }).notNull(),
    responseMs: integer('response_ms').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('concierge_events_branch_intent_idx').on(t.branchId, t.intent)],
);
