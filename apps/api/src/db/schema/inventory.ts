import {
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { branches, users } from './core.js';
import { servicePackages } from './operations.js';

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 20 }),
    email: varchar('email', { length: 120 }),
    address: text('address'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('suppliers_branch_idx').on(t.branchId)],
);

export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    category: varchar('category', { length: 60 }).notNull(),
    unit: varchar('unit', { length: 24 }).notNull(),
    currentStock: integer('current_stock').default(0).notNull(),
    minStock: integer('min_stock').default(5).notNull(),
    unitCostPaise: integer('unit_cost_paise').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('inventory_items_branch_idx').on(t.branchId)],
);

export const inventoryTransactions = pgTable(
  'inventory_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'cascade' }),
    supplierId: uuid('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    type: varchar('type', { length: 24 }).notNull(),
    quantityDelta: integer('quantity_delta').notNull(),
    unitCostPaise: integer('unit_cost_paise'),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('inventory_tx_item_idx').on(t.itemId)],
);

export const packageConsumables = pgTable(
  'package_consumables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => servicePackages.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'cascade' }),
    quantityPerWash: integer('quantity_per_wash').notNull(),
  },
  (t) => [index('pkg_consumables_pkg_idx').on(t.packageId)],
);

export const equipmentAssets = pgTable(
  'equipment_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    bayNumber: varchar('bay_number', { length: 24 }),
    purchaseDate: date('purchase_date'),
    purchasePricePaise: integer('purchase_price_paise').default(0).notNull(),
    warrantyExpiry: date('warranty_expiry'),
    vendorContact: varchar('vendor_contact', { length: 120 }),
    maintenanceIntervalDays: integer('maintenance_interval_days').default(30).notNull(),
    status: varchar('status', { length: 24 }).default('working').notNull(),
    usageHours: integer('usage_hours').default(0).notNull(),
    lastServicedAt: timestamp('last_serviced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('equipment_assets_branch_status_idx').on(t.branchId, t.status)],
);

export const equipmentServiceLogs = pgTable(
  'equipment_service_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipmentAssets.id, { onDelete: 'cascade' }),
    logType: varchar('log_type', { length: 24 }).notNull(),
    notes: text('notes').notNull(),
    photoUrl: text('photo_url'),
    costPaise: integer('cost_paise').default(0).notNull(),
    postedExpenseId: uuid('posted_expense_id'),
    reportedByUserId: uuid('reported_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('equipment_logs_equip_idx').on(t.equipmentId)],
);
