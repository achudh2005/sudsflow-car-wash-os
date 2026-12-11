CREATE TABLE "shift_checklist_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "shift_type" varchar(16) NOT NULL,
  "title" varchar(120) NOT NULL,
  "due_time" varchar(8) DEFAULT '09:00' NOT NULL,
  "items" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "shift_checklist_tpl_branch_idx" ON "shift_checklist_templates" ("branch_id", "shift_type", "is_active");
--> statement-breakpoint
CREATE TABLE "shift_checklist_submissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "template_id" uuid NOT NULL REFERENCES "shift_checklist_templates"("id") ON DELETE cascade,
  "shift_type" varchar(16) NOT NULL,
  "submission_date" date NOT NULL,
  "submitted_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "results" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "cash_expected_paise" integer,
  "cash_counted_paise" integer,
  "owner_comment" text,
  "owner_status" varchar(24) DEFAULT 'pending_review' NOT NULL,
  "reviewed_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "shift_checklist_sub_branch_date_idx" ON "shift_checklist_submissions" ("branch_id", "submission_date");
