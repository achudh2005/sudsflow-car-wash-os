CREATE TABLE "vehicle_care_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "vehicle_id" uuid NOT NULL UNIQUE REFERENCES "vehicles"("id") ON DELETE cascade,
  "paint_type" varchar(32) DEFAULT 'standard' NOT NULL,
  "restrictions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "standing_instructions" text,
  "is_critical" boolean DEFAULT false NOT NULL,
  "preferred_package_id" uuid,
  "preferred_addon_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "preferred_pickup_time" varchar(32),
  "updated_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "vehicle_care_profiles_branch_idx" ON "vehicle_care_profiles" ("branch_id");
--> statement-breakpoint
CREATE TABLE "care_profile_acknowledgements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "branch_id" uuid NOT NULL REFERENCES "branches"("id") ON DELETE restrict,
  "order_id" uuid NOT NULL,
  "vehicle_id" uuid NOT NULL REFERENCES "vehicles"("id") ON DELETE cascade,
  "acknowledged_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "acknowledged_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "care_ack_order_user_idx" ON "care_profile_acknowledgements" ("order_id", "acknowledged_by_user_id");
