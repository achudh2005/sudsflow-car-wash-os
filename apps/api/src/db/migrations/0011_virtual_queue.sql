CREATE TABLE "virtual_queue_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "token_number" varchar(16) NOT NULL,
  "plate_number" varchar(20) NOT NULL,
  "plate_formatted" varchar(28) NOT NULL,
  "phone" varchar(20) NOT NULL,
  "priority" integer DEFAULT 0 NOT NULL,
  "position_order" integer NOT NULL,
  "status" varchar(24) DEFAULT 'waiting' NOT NULL,
  "bay_number" varchar(24),
  "called_at" timestamp with time zone,
  "converted_order_id" uuid REFERENCES "service_orders"("id") ON DELETE set null,
  "reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "virtual_queue_branch_token_idx" ON "virtual_queue_tokens" ("branch_id", "token_number");
--> statement-breakpoint
CREATE INDEX "virtual_queue_branch_status_idx" ON "virtual_queue_tokens" ("branch_id", "status", "priority", "position_order");
