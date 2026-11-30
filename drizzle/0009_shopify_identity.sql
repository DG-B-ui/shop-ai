ALTER TABLE "products" ADD COLUMN "shopify_handle" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "shopify_title" text;--> statement-breakpoint
-- Hand-edited (the snapshot is unaffected): backfill from each product's last
-- imported rows (raw) when they came from a Shopify export, i.e. have a Title
-- column and a handle column by its current ("URL handle") or older ("Handle")
-- name, the same rule the importer now uses. The handle from the first row;
-- the Title exactly as in the file, from the first row that has one.
UPDATE "products" SET
  "shopify_handle" = COALESCE(NULLIF("raw"->0->>'URL handle', ''), NULLIF("raw"->0->>'Handle', '')),
  "shopify_title" = (
    SELECT "row"->>'Title' FROM jsonb_array_elements("raw") AS "row"
    WHERE COALESCE("row"->>'Title', '') <> '' LIMIT 1
  )
WHERE "raw"->0 ? 'Title' AND ("raw"->0 ? 'URL handle' OR "raw"->0 ? 'Handle');
