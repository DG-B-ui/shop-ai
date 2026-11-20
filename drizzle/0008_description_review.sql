CREATE TYPE "public"."description_source" AS ENUM('generated', 'edited', 'sample');--> statement-breakpoint
ALTER TABLE "product_descriptions" ALTER COLUMN "model" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "product_descriptions" ALTER COLUMN "input_tokens" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "product_descriptions" ALTER COLUMN "output_tokens" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "product_descriptions" ADD COLUMN "source" "description_source" DEFAULT 'generated' NOT NULL;--> statement-breakpoint
-- Hand-edited (two changes, the snapshot is unaffected):
-- 1. Existing sample-seed rows (npm run db:seed:descriptions) were only
--    recognisable by model = 'sample'; mark them as source 'sample'.
UPDATE "product_descriptions" SET "source" = 'sample' WHERE "model" = 'sample';--> statement-breakpoint
ALTER TABLE "product_descriptions" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
-- 2. The UNIQUE (id, product_id) constraint is created before the foreign key
--    that references it (drizzle-kit emitted them the other way round).
ALTER TABLE "product_descriptions" ADD CONSTRAINT "product_descriptions_id_product_id_unique" UNIQUE("id","product_id");--> statement-breakpoint
ALTER TABLE "product_descriptions" ADD CONSTRAINT "product_descriptions_parent_fk" FOREIGN KEY ("parent_id","product_id") REFERENCES "public"."product_descriptions"("id","product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_descriptions" ADD CONSTRAINT "product_descriptions_parent_iff_edited" CHECK (("product_descriptions"."source" = 'edited') = ("product_descriptions"."parent_id" is not null));--> statement-breakpoint
ALTER TABLE "product_descriptions" ADD CONSTRAINT "product_descriptions_generated_has_usage" CHECK ("product_descriptions"."source" <> 'generated' or ("product_descriptions"."model" is not null and "product_descriptions"."input_tokens" is not null and "product_descriptions"."output_tokens" is not null));