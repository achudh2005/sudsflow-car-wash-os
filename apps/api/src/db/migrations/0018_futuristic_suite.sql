CREATE TABLE "crew_tips" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "order_id" uuid NOT NULL REFERENCES "service_orders"("id") ON DELETE cascade,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
  "amount_paise" integer NOT NULL,
  "message" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "crew_tips_order_idx" ON "crew_tips" ("order_id");
--> statement-breakpoint
CREATE TABLE "wash_passes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
  "plan_name" varchar(80) NOT NULL,
  "total_washes" integer NOT NULL,
  "remaining_washes" integer NOT NULL,
  "pass_code" varchar(32) NOT NULL UNIQUE,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "wash_passes_cust_idx" ON "wash_passes" ("customer_id");
--> statement-breakpoint
CREATE TABLE "valet_trips" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "order_id" uuid NOT NULL REFERENCES "service_orders"("id") ON DELETE cascade,
  "trip_type" varchar(16) NOT NULL,
  "driver_name" varchar(80) NOT NULL,
  "pickup_address" text NOT NULL,
  "handover_otp" varchar(8) NOT NULL,
  "status" varchar(24) DEFAULT 'dispatched' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "valet_trips_order_idx" ON "valet_trips" ("order_id");
--> statement-breakpoint
CREATE TABLE "household_wallets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "customer_id" uuid NOT NULL UNIQUE REFERENCES "customers"("id") ON DELETE cascade,
  "balance_paise" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bay_telemetry" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "bay_number" varchar(24) NOT NULL,
  "water_psi" integer NOT NULL,
  "foam_ratio_pct" integer NOT NULL,
  "power_kw_x10" integer NOT NULL,
  "alert_triggered" boolean DEFAULT false NOT NULL,
  "recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "bay_telemetry_branch_idx" ON "bay_telemetry" ("branch_id", "bay_number");
--> statement-breakpoint
CREATE TABLE "shift_swaps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "requester_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "claimed_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "shift_date" date NOT NULL,
  "reason" text NOT NULL,
  "status" varchar(24) DEFAULT 'open' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "shift_swaps_branch_idx" ON "shift_swaps" ("branch_id", "status");
--> statement-breakpoint
CREATE TABLE "key_rack_slots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "slot_code" varchar(16) NOT NULL,
  "order_id" uuid REFERENCES "service_orders"("id") ON DELETE set null,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "key_rack_branch_slot_idx" ON "key_rack_slots" ("branch_id", "slot_code");
--> statement-breakpoint
CREATE TABLE "fleet_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "company_name" varchar(120) NOT NULL,
  "gstin" varchar(24),
  "contact_phone" varchar(20) NOT NULL,
  "monthly_credit_limit_paise" integer DEFAULT 500000 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "fleet_accounts_branch_idx" ON "fleet_accounts" ("branch_id");
--> statement-breakpoint
CREATE TABLE "coating_warranties" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "vehicle_id" uuid NOT NULL REFERENCES "vehicles"("id") ON DELETE cascade,
  "package_name" varchar(120) NOT NULL,
  "years" integer DEFAULT 3 NOT NULL,
  "certificate_code" varchar(32) NOT NULL UNIQUE,
  "next_inspection_date" date NOT NULL,
  "expires_at" date NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "coating_warranties_veh_idx" ON "coating_warranties" ("vehicle_id");
--> statement-breakpoint
CREATE TABLE "partner_vouchers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "partner_name" varchar(80) NOT NULL,
  "offer_title" varchar(120) NOT NULL,
  "voucher_code" varchar(32) NOT NULL UNIQUE,
  "is_redeemed" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
