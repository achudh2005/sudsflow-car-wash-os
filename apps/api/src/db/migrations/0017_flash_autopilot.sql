CREATE TABLE "flash_offer_campaigns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "status" varchar(24) DEFAULT 'proposed' NOT NULL,
  "utilisation_pct" integer DEFAULT 0 NOT NULL,
  "discount_percent" integer DEFAULT 15 NOT NULL,
  "max_messages" integer DEFAULT 20 NOT NULL,
  "daily_budget_paise" integer DEFAULT 200000 NOT NULL,
  "min_gap_days" integer DEFAULT 14 NOT NULL,
  "window_label" varchar(64) DEFAULT 'Next 2 hours' NOT NULL,
  "messages_sent" integer DEFAULT 0 NOT NULL,
  "redemptions" integer DEFAULT 0 NOT NULL,
  "incremental_revenue_paise" integer DEFAULT 0 NOT NULL,
  "discount_cost_paise" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "flash_campaigns_branch_idx" ON "flash_offer_campaigns" ("branch_id", "status");
--> statement-breakpoint
CREATE TABLE "flash_offer_dispatches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "campaign_id" uuid NOT NULL REFERENCES "flash_offer_campaigns"("id") ON DELETE cascade,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
  "coupon_code" varchar(32) NOT NULL UNIQUE,
  "redeemed" boolean DEFAULT false NOT NULL,
  "sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "flash_dispatches_cust_sent_idx" ON "flash_offer_dispatches" ("customer_id", "sent_at");
