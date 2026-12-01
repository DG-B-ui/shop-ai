CREATE TYPE "public"."generation_photo_status" AS ENUM('off', 'used', 'failed');--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "photo_status" "generation_photo_status" DEFAULT 'off' NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "photo_url" text;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "photo_error" text;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "photo_width" integer;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "photo_height" integer;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "photo_bytes" integer;--> statement-breakpoint
ALTER TABLE "generation_attempts" ADD COLUMN "photo_tokens" integer;--> statement-breakpoint
ALTER TABLE "product_descriptions" ADD COLUMN "photo_used" boolean DEFAULT false NOT NULL;