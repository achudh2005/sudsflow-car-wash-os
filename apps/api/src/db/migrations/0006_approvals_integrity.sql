CREATE TABLE "approval_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "requested_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "request_type" varchar(32) NOT NULL,
  "entity_type" varchar(32) NOT NULL,
  "entity_id" uuid NOT NULL,
  "amount_paise" integer DEFAULT 0 NOT NULL,
  "discount_percent" integer DEFAULT 0 NOT NULL,
  "reason" text NOT NULL,
  "status" varchar(24) DEFAULT 'pending' NOT NULL,
  "decided_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "decision_note" text,
  "decided_at" timestamp with time zone,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "approval_requests_branch_status_idx" ON "approval_requests" ("branch_id", "status");
--> statement-breakpoint
CREATE TABLE "integrity_alerts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "alert_type" varchar(48) NOT NULL,
  "severity" varchar(16) DEFAULT 'medium' NOT NULL,
  "subject_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "summary" text NOT NULL,
  "evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" varchar(24) DEFAULT 'open' NOT NULL,
  "reviewed_by" uuid REFERENCES "users"("id") ON DELETE set null,
  "review_note" text,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "integrity_alerts_branch_status_idx" ON "integrity_alerts" ("branch_id", "status");
