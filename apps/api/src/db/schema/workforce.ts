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

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' })
      .unique(),
    employeeCode: varchar('employee_code', { length: 24 }).notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 20 }).notNull(),
    email: varchar('email', { length: 120 }),
    address: text('address'),
    photoUrl: text('photo_url'),
    joiningDate: date('joining_date').notNull(),
    designation: varchar('designation', { length: 80 }).default('Wash Specialist').notNull(),
    baseSalaryPaise: integer('base_salary_paise').default(1500000).notNull(),
    workingShift: varchar('working_shift', { length: 60 }).default('08:30 - 18:30').notNull(),
    emergencyContactName: varchar('emergency_contact_name', { length: 120 }),
    emergencyContactPhone: varchar('emergency_contact_phone', { length: 20 }),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('employees_branch_code_idx').on(t.branchId, t.employeeCode),
    index('employees_branch_idx').on(t.branchId),
  ],
);

export const attendance = pgTable(
  'attendance',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    workDate: date('work_date').notNull(),
    checkInAt: timestamp('check_in_at', { withTimezone: true }),
    checkOutAt: timestamp('check_out_at', { withTimezone: true }),
    breakMinutes: integer('break_minutes').default(0).notNull(),
    overtimeMinutes: integer('overtime_minutes').default(0).notNull(),
    status: varchar('status', { length: 24 }).default('present').notNull(),
    isLate: boolean('is_late').default(false).notNull(),
    notes: text('notes'),
    correctedByUserId: uuid('corrected_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('attendance_emp_date_idx').on(t.employeeId, t.workDate),
    index('attendance_branch_date_idx').on(t.branchId, t.workDate),
  ],
);

export const leaveRequests = pgTable(
  'leave_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    reason: text('reason').notNull(),
    status: varchar('status', { length: 24 }).default('pending').notNull(),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('leave_requests_emp_idx').on(t.employeeId)],
);

export const salaries = pgTable(
  'salaries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    baseSalaryPaise: integer('base_salary_paise').notNull(),
    allowancesPaise: integer('allowances_paise').default(0).notNull(),
    commissionPerWashPaise: integer('commission_per_wash_paise').default(0).notNull(),
    effectiveFrom: date('effective_from').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('salaries_emp_idx').on(t.employeeId)],
);

export const salaryTransactions = pgTable(
  'salary_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    monthYear: varchar('month_year', { length: 7 }).notNull(),
    type: varchar('type', { length: 24 }).notNull(),
    amountPaise: integer('amount_paise').notNull(),
    notes: text('notes'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('salary_tx_emp_month_idx').on(t.employeeId, t.monthYear)],
);

export const staffTargets = pgTable(
  'staff_targets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'cascade' }),
    periodType: varchar('period_type', { length: 16 }).default('daily').notNull(),
    targetCars: integer('target_cars').default(8).notNull(),
    maxAvgMinutes: integer('max_avg_minutes').default(45).notNull(),
    bonusPerExtraCarPaise: integer('bonus_per_extra_car_paise').default(5000).notNull(),
    zeroReworkBonusPaise: integer('zero_rework_bonus_paise').default(15000).notNull(),
    reworkPenaltyPaise: integer('rework_penalty_paise').default(2500).notNull(),
    showScoreboardToStaff: boolean('show_scoreboard_to_staff').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('staff_targets_branch_active_idx').on(t.branchId, t.isActive)],
);

export const incentivePayouts = pgTable(
  'incentive_payouts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    employeeId: uuid('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'cascade' }),
    targetDate: varchar('target_date', { length: 16 }).notNull(),
    carsCreditedX100: integer('cars_credited_x100').default(0).notNull(),
    reworkCount: integer('rework_count').default(0).notNull(),
    amountPaise: integer('amount_paise').default(0).notNull(),
    calculationBreakdown: jsonb('calculation_breakdown')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    status: varchar('status', { length: 24 }).default('pending').notNull(),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    salaryTransactionId: uuid('salary_transaction_id').references(() => salaryTransactions.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('incentive_payouts_branch_status_idx').on(t.branchId, t.status)],
);

export const sharedStations = pgTable(
  'shared_stations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 100 }).notNull(),
    autoLockSeconds: integer('auto_lock_seconds').default(60).notNull(),
    autoClockIn: boolean('auto_clock_in').default(false).notNull(),
    isLocked: boolean('is_locked').default(false).notNull(),
    isRevoked: boolean('is_revoked').default(false).notNull(),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('shared_stations_branch_idx').on(t.branchId, t.isRevoked)],
);

export const staffPins = pgTable(
  'staff_pins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    pinHash: text('pin_hash').notNull(),
    failedAttempts: integer('failed_attempts').default(0).notNull(),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('staff_pins_branch_idx').on(t.branchId)],
);
