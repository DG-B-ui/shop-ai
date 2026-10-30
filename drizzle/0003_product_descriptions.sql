CREATE TYPE "public"."description_status" AS ENUM('draft', 'approved');--> statement-breakpoint
CREATE TABLE "product_descriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"status" "description_status" DEFAULT 'draft' NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"short_description" text NOT NULL,
	"long_description" text NOT NULL,
	"bullets" text[] NOT NULL,
	"meta_description" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_descriptions_product_id_version_unique" UNIQUE("product_id","version")
);
--> statement-breakpoint
ALTER TABLE "product_descriptions" ADD CONSTRAINT "product_descriptions_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_descriptions_one_approved_per_product" ON "product_descriptions" USING btree ("product_id") WHERE "product_descriptions"."status" = 'approved';