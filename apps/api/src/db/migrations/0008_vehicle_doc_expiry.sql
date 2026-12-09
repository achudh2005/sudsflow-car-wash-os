ALTER TABLE "vehicles" ADD COLUMN "service_due_date" date;
--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "fitness_expiry" date;
--> statement-breakpoint
CREATE TABLE "doc_expiry_reminders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "vehicle_id" uuid NOT NULL REFERENCES "vehicles"("id") ON DELETE cascade,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE cascade,
  "doc_type" varchar(24) NOT NULL,
  "due_date" date NOT NULL,
  "days_before" integer NOT NULL,
  "status" varchar(24) DEFAULT 'sent' NOT NULL,
  "sent_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "doc_expiry_reminders_lookup_idx" ON "doc_expiry_reminders" ("vehicle_id", "doc_type", "due_date", "days_before");
