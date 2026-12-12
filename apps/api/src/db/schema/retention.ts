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
import { branches } from './core.js';
import { customers } from './crm.js';
import { serviceOrders } from './operations.js';

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 80 }).notNull(),
    pricePaise: integer('price_paise').notNull(),
    durationDays: integer('duration_days').notNull(),
    washCredits: integer('wash_credits').default(0).notNull(),
    discountPercent: integer('discount_percent').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('memberships_branch_idx').on(t.branchId)],
);

export const loyaltyAccounts = pgTable(
  'loyalty_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' })
      .unique(),
    tier: varchar('tier', { length: 24 }).default('silver').notNull(),
    pointsBalance: integer('points_balance').default(0).notNull(),
    washCredits: integer('wash_credits').default(0).notNull(),
    lifetimeWashes: integer('lifetime_washes').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('loyalty_accounts_branch_idx').on(t.branchId)],
);

export const loyaltyTransactions = pgTable(
  'loyalty_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => loyaltyAccounts.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => serviceOrders.id, { onDelete: 'set null' }),
    type: varchar('type', { length: 24 }).notNull(),
    pointsDelta: integer('points_delta').default(0).notNull(),
    creditsDelta: integer('credits_delta').default(0).notNull(),
    description: text('description').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('loyalty_tx_account_idx').on(t.accountId)],
);

export const offers = pgTable(
  'offers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 120 }).notNull(),
    description: text('description'),
    discountType: varchar('discount_type', { length: 24 }).notNull(),
    discountValue: integer('discount_value').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('offers_branch_idx').on(t.branchId)],
);

export const coupons = pgTable(
  'coupons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 32 }).notNull(),
    discountType: varchar('discount_type', { length: 24 }).notNull(),
    discountValue: integer('discount_value').notNull(),
    minBillPaise: integer('min_bill_paise').default(0).notNull(),
    maxUses: integer('max_uses'),
    maxUsesPerCustomer: integer('max_uses_per_customer').default(1).notNull(),
    usedCount: integer('used_count').default(0).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('coupons_branch_code_idx').on(t.branchId, t.code)],
);

export const couponRedemptions = pgTable(
  'coupon_redemptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    couponId: uuid('coupon_id')
      .notNull()
      .references(() => coupons.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => serviceOrders.id, { onDelete: 'cascade' }),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('coupon_redemption_order_idx').on(t.couponId, t.orderId)],
);

export const referrals = pgTable(
  'referrals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    referrerCustomerId: uuid('referrer_customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    referredCustomerId: uuid('referred_customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    rewardPoints: integer('reward_points').default(100).notNull(),
    status: varchar('status', { length: 24 }).default('pending').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('referrals_referrer_idx').on(t.referrerCustomerId)],
);

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    segmentFilter: jsonb('segment_filter').notNull(),
    templateId: uuid('template_id'),
    status: varchar('status', { length: 24 }).default('draft').notNull(),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    sentCount: integer('sent_count').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('campaigns_branch_idx').on(t.branchId)],
);

export const campaignRecipients = pgTable(
  'campaign_recipients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => campaigns.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 24 }).default('queued').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (t) => [index('campaign_recipients_camp_idx').on(t.campaignId)],
);

export const flashOfferCampaigns = pgTable(
  'flash_offer_campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 24 }).default('proposed').notNull(),
    utilisationPct: integer('utilisation_pct').default(0).notNull(),
    discountPercent: integer('discount_percent').default(15).notNull(),
    maxMessages: integer('max_messages').default(20).notNull(),
    dailyBudgetPaise: integer('daily_budget_paise').default(200000).notNull(),
    minGapDays: integer('min_gap_days').default(14).notNull(),
    windowLabel: varchar('window_label', { length: 64 }).default('Next 2 hours').notNull(),
    messagesSent: integer('messages_sent').default(0).notNull(),
    redemptions: integer('redemptions').default(0).notNull(),
    incrementalRevenuePaise: integer('incremental_revenue_paise').default(0).notNull(),
    discountCostPaise: integer('discount_cost_paise').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('flash_campaigns_branch_idx').on(t.branchId, t.status)],
);

export const flashOfferDispatches = pgTable(
  'flash_offer_dispatches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    campaignId: uuid('campaign_id')
      .notNull()
      .references(() => flashOfferCampaigns.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    couponCode: varchar('coupon_code', { length: 32 }).notNull().unique(),
    redeemed: boolean('redeemed').default(false).notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('flash_dispatches_cust_sent_idx').on(t.customerId, t.sentAt)],
);
