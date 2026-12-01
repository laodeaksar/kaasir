ALTER TYPE "public"."sale_payment_status" ADD VALUE IF NOT EXISTS 'cicil';--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN IF NOT EXISTS "paid_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "sales" SET "paid_amount" = "total" WHERE "payment_status" = 'lunas' AND "paid_amount" = 0;--> statement-breakpoint
ALTER TABLE "sales" DROP CONSTRAINT IF EXISTS "sales_debt_requires_customer";--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_debt_requires_customer" CHECK ("sales"."payment_status" = 'lunas' OR "sales"."customer_id" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_paid_amount_valid" CHECK ("sales"."paid_amount" >= 0 AND "sales"."paid_amount" <= "sales"."total");--> statement-breakpoint
ALTER TABLE "debt_payments" ADD COLUMN IF NOT EXISTS "sale_id" uuid;--> statement-breakpoint
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debt_payments_sale_id_idx" ON "debt_payments" USING btree ("sale_id");
