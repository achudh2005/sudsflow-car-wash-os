CREATE TABLE "concierge_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "phone" varchar(20) NOT NULL,
  "customer_id" uuid REFERENCES "customers"("id") ON DELETE set null,
  "language" varchar(8) DEFAULT 'en' NOT NULL,
  "state" varchar(32) DEFAULT 'menu' NOT NULL,
  "draft_booking" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "unknown_streak" integer DEFAULT 0 NOT NULL,
  "handoff_requested_at" timestamp with time zone,
  "bot_paused_until" timestamp with time zone,
  "last_inbound_at" timestamp with time zone DEFAULT now() NOT NULL,
  "blocked_until" timestamp with time zone,
  "resolved_without_human" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "concierge_sessions_branch_phone_idx" ON "concierge_sessions" ("branch_id", "phone");
--> statement-breakpoint
CREATE TABLE "concierge_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "session_id" uuid NOT NULL REFERENCES "concierge_sessions"("id") ON DELETE cascade,
  "intent" varchar(32) NOT NULL,
  "response_ms" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "concierge_events_branch_intent_idx" ON "concierge_events" ("branch_id", "intent");
