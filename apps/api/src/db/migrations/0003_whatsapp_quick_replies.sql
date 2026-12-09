CREATE TABLE IF NOT EXISTS "whatsapp_quick_reply_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
  "action" varchar(32) NOT NULL,
  "payload_hash" varchar(128) NOT NULL UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wa_qr_branch_action_idx" ON "whatsapp_quick_reply_events" ("branch_id", "action");
