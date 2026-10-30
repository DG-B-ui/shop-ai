# PRD: Phases 0–1, Description generator

Oct 28, 2026 · Dan · Status: draft

## 1. Problem

Small online shops in Romania copy product descriptions from suppliers. The text is often in English or badly translated, and it has no SEO. Rewriting it by hand takes hours per batch of products.

## 2. User

One persona for Phases 0–1: **the shop owner**, who runs a small Shopify shop alone or with one or two people, manages the catalogue themselves, and is comfortable exporting and importing CSV files.

One account in our app = one shop owner = one shop.

Requirements are set by us for now; validation with real shop owners is postponed until there is a working demo.

## 3. Goal of Phase 1

The owner uploads a Shopify product CSV, gets a Romanian description and SEO meta for each product, reviews them, and exports a CSV that Shopify can import to update the shop.

**Done when:** a 50-product Shopify CSV can go through upload → generate → review → export, and the exported file imports into a Shopify development store without errors.

## 4. Scope

**In scope (Phases 0–1)**

- Phase 0: login, database, seed data, deploy (see roadmap)
- Upload of a Shopify product CSV
- Product list with status
- Single-product generation, streamed to the screen
- Product photo used as optional input
- Review: edit, approve, regenerate
- Export of approved products as a Shopify CSV
- Token usage recorded per generation

**Out of scope (later phases)**

- Other platforms (WooCommerce, Gomag, MerchantPro) and custom column mapping
- Bulk generation and the Batch API (Phase 2)
- Brand voice settings, banned words, SEO keywords per shop (Phase 2)
- Several shops per account, teams, billing
- Syncing directly with Shopify through its API (Phase 4)
- Languages other than Romanian

## 5. Core rule: importers and the internal `Product`

Every input format is translated into our own `Product` type by an **importer**. Everything after import (database, generation, review, export) works only with `Product` and never reads the original CSV columns.

```
Shopify CSV  ──→  Shopify importer  ──→  Product  ──→  DB, generation, review, export
(later) WooCommerce CSV  ──→  WooCommerce importer  ──┘
```

- Importers are business logic, so they live in the services layer: `src/server/services/importers/`, one file per format (`shopify.ts` + `shopify.test.ts`). Test fixture CSVs go in `src/server/services/importers/__fixtures__/`.
- Adding a platform = adding one importer. Nothing else changes.

## 6. Data model

| Table | Main fields | Notes |
| --- | --- | --- |
| `users` | from Better Auth | |
| `shops` | `id`, `ownerId` (unique), `name` | 1:1 with user now; the table makes several shops per user possible later |
| `products` | `id`, `shopId`, `handle`, `name`, `currentDescription`, `brand`, `category`, `tags`, `sku`, `price`, `imageUrl`, `source`, `raw` | `handle` unique per shop; `source` = `"shopify-csv"`; `raw` = original row(s) as JSON |
| `product_descriptions` | `id`, `productId`, `status`, `version`, `title`, `shortDescription`, `longDescription`, `bullets`, `metaDescription`, `model`, `inputTokens`, `outputTokens`, `createdAt`, `approvedAt` | `status`: `draft` / `approved`; `version` 1, 2, 3… per product; several per product (history), at most one `approved` |

Rules:

- Every generation is saved as a new `draft` version.
- Approving a description sets it to `approved` and moves the previously approved one (if any) back to `draft`. Regenerating never changes the approved one.
- Product status in the UI is derived: **no description** (no descriptions), **draft** (descriptions exist, none approved), **approved** (one approved).
- If an approved product also has a draft newer than the approved one, the list shows **approved** with a "new draft" badge. Export always uses the approved description.

## 7. Shopify CSV import

Columns read: `Handle`, `Title`, `Body (HTML)`, `Vendor`, `Type`, `Tags`, `Variant SKU`, `Variant Price`, `Image Src`. Other columns are kept only in `raw`.

Rules:

- Rows with the same `Handle` belong to one product (variants and extra images). The first row with a `Title` gives the product data; SKU and price come from the first variant row; the image is the first non-empty `Image Src`.
- Rows without a `Handle` are rejected with a row-level error.
- Importing a `Handle` that already exists in the shop updates that product instead of duplicating it.
- UTF-8, Romanian diacritics preserved. Limits: 5 MB and 1,000 products per file.
- Validation with Zod: the upload (file type, size) and every parsed row, before anything is saved. A row that fails becomes a row error; the rest still import.
- Before saving, the owner sees a preview: number of products found and a list of row errors.

## 8. User flows

1. **Sign up / log in** with email and password.
2. **Upload**: choose a CSV → preview → confirm import.
3. **Product list**: name, image thumbnail, status; filter by status.
4. **Product page**: original data and photo on one side; on the other, the **Generează** button. The description streams in as it is written; SEO title and description appear when it finishes.
5. **Review**: edit any field, then **Aprobă**, or **Regenerează** for a new draft. Previous generations stay in a history list on the product page; any of them can be approved.
6. **Export**: download approved products as a Shopify CSV with `Handle`, `Title`, `Body (HTML)`, `SEO Title`, `SEO Description`, ready to import into Shopify with the "overwrite existing products" option.

The interface is in Romanian (all user-facing text).

## 9. Generation

**Input:** product name, brand, category, tags, existing description (any language; used as a source of facts), and the product photo if `imageUrl` is set.

**Output** (validated with Zod):

| Field | Rules |
| --- | --- |
| `title` | SEO title, at most 70 characters; exported as `SEO Title` |
| `shortDescription` | plain text, at most 300 characters |
| `longDescription` | Romanian, about 120–250 words; only `<p>`, `<h2>`, `<h3>`, `<ul>`, `<li>`, `<strong>`, `<em>`, no attributes; sanitized on the server before saving; exported as `Body (HTML)` |
| `bullets` | 3–6 short plain-text items |
| `metaDescription` | at most 160 characters; exported as `SEO Description` |

If the output fails validation, Claude gets one retry with the validation errors; a refusal or a response cut off at the token limit is not retried.

**Writing rules:**

- Correct Romanian with diacritics (ș and ț with comma below).
- Use only facts from the input or clearly visible in the photo; never invent specifications, materials or dimensions.
- No unverifiable superlatives ("cel mai bun", "nr. 1").

**Errors:** if Claude refuses, the output fails validation, or the call fails, the owner sees a clear message and can retry. If the photo cannot be loaded, generation continues from text only.

**Logic:** all generation code lives in `src/server/services/` and goes through `ai.ts`. The model name is set in one place. Tokens are saved on every generation.

## 10. Testing

- **Unit (Vitest):** Shopify importer against fixture CSVs (variants, missing handle, diacritics); generation service with the SDK mocked; Zod output validation.
- **E2E (Playwright):** one test per user-facing flow, with a fake AI response so tests cost nothing:
  - sign up, log in, log out
  - upload: preview with row errors, then confirm import
  - product list: filter by status, "new draft" badge
  - generate, edit, approve
  - regenerate, history, approve an older generation
  - export of approved products
- **Seed data:** `scripts/seed.ts` imports `scripts/data/seed-products.csv` (about 200 mock products in Shopify format) **through the Shopify importer**, so seeding also exercises the importer. The CSV mixes English descriptions, poor Romanian, empty descriptions and products with variants.

## 11. Open questions

- Is a Romanian description of 120–250 words the right length? To check against real Romanian shops before Phase 2.
- Real shop owner feedback, once there is a live demo.
