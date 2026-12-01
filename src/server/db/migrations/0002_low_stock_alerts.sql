ALTER TABLE "product_names" ADD COLUMN "low_stock_threshold" numeric(12, 1);--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "low_stock_threshold_pcs" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "low_stock_threshold_butir" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "low_stock_threshold_kg" numeric(12, 1) DEFAULT '50.0' NOT NULL;--> statement-breakpoint
ALTER TABLE "product_names" ADD CONSTRAINT "product_names_low_stock_threshold_non_negative" CHECK ("product_names"."low_stock_threshold" IS NULL OR "product_names"."low_stock_threshold" >= 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_low_stock_threshold_pcs_non_negative" CHECK ("settings"."low_stock_threshold_pcs" >= 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_low_stock_threshold_butir_non_negative" CHECK ("settings"."low_stock_threshold_butir" >= 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_low_stock_threshold_kg_non_negative" CHECK ("settings"."low_stock_threshold_kg" >= 0);
