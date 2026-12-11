CREATE TABLE "evidence_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "order_id" uuid NOT NULL REFERENCES "service_orders"("id") ON DELETE cascade,
  "vehicle_id" uuid NOT NULL REFERENCES "vehicles"("id") ON DELETE cascade,
  "stage" varchar(24) NOT NULL,
  "angle" varchar(32) NOT NULL,
  "media_url" text NOT NULL,
  "sha256_hash" varchar(64) NOT NULL,
  "captured_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "notes" text,
  "captured_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "evidence_records_order_idx" ON "evidence_records" ("order_id", "stage");
--> statement-breakpoint
CREATE TABLE "evidence_disputes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "order_id" uuid NOT NULL REFERENCES "service_orders"("id") ON DELETE cascade,
  "case_notes" text NOT NULL,
  "customer_acknowledged" boolean DEFAULT false NOT NULL,
  "acknowledged_at" timestamp with time zone,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "evidence_disputes_order_idx" ON "evidence_disputes" ("order_id");
