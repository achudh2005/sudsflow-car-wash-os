CREATE TABLE "staff_targets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "employee_id" uuid REFERENCES "employees"("id") ON DELETE cascade,
  "period_type" varchar(16) DEFAULT 'daily' NOT NULL,
  "target_cars" integer DEFAULT 8 NOT NULL,
  "max_avg_minutes" integer DEFAULT 45 NOT NULL,
  "bonus_per_extra_car_paise" integer DEFAULT 5000 NOT NULL,
  "zero_rework_bonus_paise" integer DEFAULT 15000 NOT NULL,
  "rework_penalty_paise" integer DEFAULT 2500 NOT NULL,
  "show_scoreboard_to_staff" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "staff_targets_branch_active_idx" ON "staff_targets" ("branch_id", "is_active");
--> statement-breakpoint
CREATE TABLE "incentive_payouts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "employee_id" uuid NOT NULL REFERENCES "employees"("id") ON DELETE cascade,
  "target_date" varchar(16) NOT NULL,
  "cars_credited_x100" integer DEFAULT 0 NOT NULL,
  "rework_count" integer DEFAULT 0 NOT NULL,
  "amount_paise" integer DEFAULT 0 NOT NULL,
  "calculation_breakdown" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" varchar(24) DEFAULT 'pending' NOT NULL,
  "approved_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "salary_transaction_id" uuid REFERENCES "salary_transactions"("id") ON DELETE set null,
  "approved_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "incentive_payouts_branch_status_idx" ON "incentive_payouts" ("branch_id", "status");
