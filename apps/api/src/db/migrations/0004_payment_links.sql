CREATE TABLE IF NOT EXISTS "payment_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "invoice_id" uuid NOT NULL REFERENCES "invoices"("id") ON DELETE cascade,
  "order_id" uuid NOT NULL REFERENCES "service_orders"("id") ON DELETE cascade,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
  "provider" varchar(24) DEFAULT 'mock' NOT NULL,
  "provider_link_id" varchar(120) NOT NULL UNIQUE,
  "short_url" text NOT NULL,
  "amount_paise" integer NOT NULL,
  "fee_paise" integer DEFAULT 0 NOT NULL,
  "status" varchar(24) DEFAULT 'created' NOT NULL,
  "webhook_event_id" varchar(120),
  "paid_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_links_branch_status_idx" ON "payment_links" ("branch_id", "status");
