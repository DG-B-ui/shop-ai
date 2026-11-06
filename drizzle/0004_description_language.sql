CREATE TYPE "public"."description_language" AS ENUM('ro', 'en');--> statement-breakpoint
-- Hand-edited: existing descriptions were all generated in Romanian, so the
-- column is added with DEFAULT 'ro' to backfill them, then the default is
-- dropped so every new row must set its language (matches schema.ts).
ALTER TABLE "product_descriptions" ADD COLUMN "language" "description_language" DEFAULT 'ro' NOT NULL;--> statement-breakpoint
ALTER TABLE "product_descriptions" ALTER COLUMN "language" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "description_language" "description_language" DEFAULT 'ro' NOT NULL;
