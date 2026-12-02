ALTER TABLE "shops" ADD COLUMN "is_demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "shops_single_demo" ON "shops" USING btree ("is_demo") WHERE "shops"."is_demo";--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_demo_unowned" CHECK (not "shops"."is_demo" or "shops"."owner_id" is null);