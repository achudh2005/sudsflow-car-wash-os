CREATE TABLE IF NOT EXISTS "upsell_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "name" varchar(120) NOT NULL,
  "addon_id" uuid NOT NULL REFERENCES "service_addons"("id") ON DELETE cascade,
  "message" varchar(240) NOT NULL,
  "min_days_since_wash" integer DEFAULT 0 NOT NULL,
  "vehicle_category" varchar(24),
  "promo_price_paise" integer,
  "cooldown_days" integer DEFAULT 30 NOT NULL,
  "shown_count" integer DEFAULT 0 NOT NULL,
  "accepted_count" integer DEFAULT 0 NOT NULL,
  "declined_count" integer DEFAULT 0 NOT NULL,
  "revenue_added_paise" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "upsell_rules_branch_idx" ON "upsell_rules" ("branch_id", "is_active");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "upsell_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "rule_id" uuid NOT NULL REFERENCES "upsell_rules"("id") ON DELETE cascade,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
  "outcome" varchar(24) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "upsell_events_customer_idx" ON "upsell_events" ("customer_id", "rule_id");
