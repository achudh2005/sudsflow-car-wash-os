ALTER TABLE "service_orders" ADD COLUMN IF NOT EXISTS "delay_alert_sent_at" timestamp with time zone;
