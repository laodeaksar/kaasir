-- Migrasi Model Barang Dua Tingkat (Nama Barang + Barang + Konversi Satuan Dasar)
-- Catatan: Mengosongkan data pengembangan lama pada tabel barang, barang masuk, transaksi, dan pembayaran utang
-- sesuai persetujuan Project Owner (akun pengguna, pengaturan, dan daftar pembeli tetap utuh).

TRUNCATE TABLE "sale_items", "sales", "debt_payments", "stock_entries", "products" CASCADE;--> statement-breakpoint

CREATE TYPE "public"."base_unit" AS ENUM('pcs', 'butir', 'kg');--> statement-breakpoint
CREATE TYPE "public"."product_type" AS ENUM('pcs', 'butir', 'kg', 'dus', 'rak', 'karung');--> statement-breakpoint

CREATE TABLE "product_names" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"base_unit" "base_unit" NOT NULL,
	"stock" numeric(12, 1) DEFAULT '0.0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_names_stock_non_negative" CHECK ("product_names"."stock" >= 0)
);--> statement-breakpoint

CREATE UNIQUE INDEX "product_names_name_lower_unique" ON "product_names" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "product_names_name_idx" ON "product_names" USING btree ("name");--> statement-breakpoint

DROP INDEX IF EXISTS "products_name_idx";--> statement-breakpoint
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_stock_non_negative";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "name";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "unit";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "stock";--> statement-breakpoint

DROP TYPE IF EXISTS "public"."product_unit";--> statement-breakpoint

ALTER TABLE "products" ADD COLUMN "product_name_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "type" "product_type" NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "content_size" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint

ALTER TABLE "products" ADD CONSTRAINT "products_product_name_id_product_names_id_fk" FOREIGN KEY ("product_name_id") REFERENCES "public"."product_names"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_content_size_positive" CHECK ("products"."content_size" > 0);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_type_content_size_valid" CHECK (("products"."type" IN ('pcs', 'butir', 'kg') AND "products"."content_size" = 1) OR ("products"."type" IN ('dus', 'rak') AND "products"."content_size" > 0) OR ("products"."type" = 'karung' AND "products"."content_size" IN (50, 25, 10, 5)));--> statement-breakpoint

CREATE UNIQUE INDEX "products_name_type_content_unique" ON "products" USING btree ("product_name_id","type","content_size");--> statement-breakpoint
CREATE INDEX "products_product_name_id_idx" ON "products" USING btree ("product_name_id");--> statement-breakpoint
CREATE INDEX "products_is_active_idx" ON "products" USING btree ("is_active");--> statement-breakpoint

ALTER TABLE "stock_entries" DROP CONSTRAINT IF EXISTS "stock_entries_quantity_positive";--> statement-breakpoint
ALTER TABLE "stock_entries" ALTER COLUMN "quantity" SET DATA TYPE numeric(12, 1) USING "quantity"::numeric(12, 1);--> statement-breakpoint
ALTER TABLE "stock_entries" ADD COLUMN "content_size" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD COLUMN "base_quantity" numeric(12, 1) NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_quantity_positive" CHECK ("stock_entries"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_content_size_positive" CHECK ("stock_entries"."content_size" > 0);--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_base_quantity_positive" CHECK ("stock_entries"."base_quantity" > 0);--> statement-breakpoint

ALTER TABLE "sale_items" DROP CONSTRAINT IF EXISTS "sale_items_quantity_positive";--> statement-breakpoint
ALTER TABLE "sale_items" ALTER COLUMN "quantity" SET DATA TYPE numeric(12, 1) USING "quantity"::numeric(12, 1);--> statement-breakpoint
ALTER TABLE "sale_items" ADD COLUMN "content_size" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "sale_items" ADD COLUMN "base_quantity" numeric(12, 1) NOT NULL;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_quantity_positive" CHECK ("sale_items"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_content_size_positive" CHECK ("sale_items"."content_size" > 0);--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_base_quantity_positive" CHECK ("sale_items"."base_quantity" > 0);