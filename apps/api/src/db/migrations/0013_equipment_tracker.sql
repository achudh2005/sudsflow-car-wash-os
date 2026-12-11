CREATE TABLE "equipment_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "name" varchar(120) NOT NULL,
  "category" varchar(40) NOT NULL,
  "bay_number" varchar(24),
  "purchase_date" date,
  "purchase_price_paise" integer DEFAULT 0 NOT NULL,
  "warranty_expiry" date,
  "vendor_contact" varchar(120),
  "maintenance_interval_days" integer DEFAULT 30 NOT NULL,
  "status" varchar(24) DEFAULT 'working' NOT NULL,
  "usage_hours" integer DEFAULT 0 NOT NULL,
  "last_serviced_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "equipment_assets_branch_status_idx" ON "equipment_assets" ("branch_id", "status");
--> statement-breakpoint
CREATE TABLE "equipment_service_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "equipment_id" uuid NOT NULL REFERENCES "equipment_assets"("id") ON DELETE cascade,
  "log_type" varchar(24) NOT NULL,
  "notes" text NOT NULL,
  "photo_url" text,
  "cost_paise" integer DEFAULT 0 NOT NULL,
  "posted_expense_id" uuid,
  "reported_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "equipment_logs_equip_idx" ON "equipment_service_logs" ("equipment_id");
