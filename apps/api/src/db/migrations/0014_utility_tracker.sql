CREATE TABLE "utility_readings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "reading_date" date NOT NULL,
  "reading_type" varchar(32) NOT NULL,
  "meter_value" integer,
  "delta_units" integer DEFAULT 0 NOT NULL,
  "unit_rate_paise" integer DEFAULT 0 NOT NULL,
  "total_cost_paise" integer DEFAULT 0 NOT NULL,
  "photo_url" text,
  "notes" text,
  "recorded_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "utility_readings_branch_date_idx" ON "utility_readings" ("branch_id", "reading_date");
