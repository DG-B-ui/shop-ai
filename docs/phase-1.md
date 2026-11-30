# Phase 1: Description generator

## Decisions
- Long description format: HTML, only p, h2, h3, ul, li, strong, em;
  sanitized on the server (sanitize-html) before saving.
- Model: ANTHROPIC_MODEL, default claude-haiku-5-5. Haiku for now: the goal
  is learning the API, not the best possible text.
- Output shape: title (≤70), shortDescription (≤300), longDescription (HTML),
  bullets (3–6), metaDescription (≤160).
- Task 1 has no streaming: structured output validated with Zod, one retry
  with the Zod errors on failure; no retry on refusal or max_tokens.
- Romanian, SEO-friendly, only the facts provided, ș/ț with comma below.
  Never auto-replace ş/ţ: a Phase 2 eval will measure it.
- Every generation saves model, inputTokens and outputTokens.
- Service signature takes { shopId, productId }; ownership is checked in the
  service.
- Two languages, two separate settings:
  - UI language (RO/EN): user toggle, stored in the URL (/ro/..., /en/...),
    via next-intl.
  - Description language (RO/EN): per-shop setting, default ro, independent
    of the UI language; saved on each generated description.
- Seed: SEED_OWNER_EMAIL seeds the 200 demo products into that user's own
  shop; otherwise into the unowned "Magazin Demo".
- CSV import: previewImport / confirmImport ({ shopId, file, mapping }),
  stateless (confirm re-parses and re-validates), ownership in the service.
  Comma or semicolon, UTF-8 (BOM ok) or windows-1250, prices with dot or
  comma; 2 MB and 1000 rows. Match by SKU, then by an explicit Handle column;
  generated handles never match (a file without either warns: re-import
  duplicates). Updates write only mapped fields and never descriptions.
  Errors and warnings are codes translated in the UI.
- Review (task 6): versions are immutable; an edit saves a new version
  (source edited, parent_id = the version it was based on). Any version can
  be approved; approving demotes the previous one in the same transaction
  (at most one approved per product, enforced by a partial unique index).
  An approved product with a newer version stays "approved" with a "new
  draft" badge. Same fields and limits as generation; HTML sanitized on the
  server with the same function.
- Prompt v2 (task 6b): the SKU and the price are no longer sent to the
  model and never appear in a description. Romanian descriptions always
  address the reader with "tu" (one fixed form for every shop; a per-shop
  setting is in Later). The long description is prose with subheadings, no
  lists: the key points live only in bullets. The full product name goes in
  the title, at most once in the long description and optionally in the
  meta. RO and EN prompts stay mirrored; prompt examples never use a
  measured product. Output schema, limits and model settings are unchanged.
  Measured before/after with `npm run ai:measure` on 3 tuned products plus
  a 3-product holdout (docs/measurements/).
- Shopify export (task 7): one row per product with Shopify's current
  column names, in the order of its official sample: Title, URL handle,
  Description, SEO title, SEO description. Description = the approved long
  description + the bullets as a <ul>, unless the sanitized long
  description already contains a <ul> (versions from before Prompt v2, or
  an owner's edit: the editor allows lists); then it is exported as it is,
  so the shop never shows the list twice. No variant, price, SKU or image
  column: Shopify leaves missing columns as they are. Only approved
  versions, and only products imported from a Shopify export:
  products.shopify_handle and shopify_title (migration 0009) hold the
  handle and the Title exactly as in that export, so the import updates and
  never renames or duplicates a product. Exported with "Overwrite products
  with matching handles". UTF-8 without BOM, LF, every field quoted; a
  Title starting with = + - @ excludes the product (formula injection).
  The short description isn't exported (no Shopify column). Sources: the
  Shopify help pages cited in docs/plans and docs/architecture.md.

## Tasks
- [x] 1. Description service (table, ai.ts generateObject, prompt, route, tests)
- [x] 2. CSV upload + preview
- [x] 2b. i18n: next-intl with URL locale prefix (/ro, /en), RO/EN message
  files, language toggle in the header, existing user-facing strings (route
  error messages) moved to keys. Per-shop description language (default ro),
  read from the shop by generateDescription (signature stays
  { shopId, productId }, no language parameter), one prompt per language
  (ș/ț rule only for RO), `language` column on product_descriptions.
- [x] 3a. Design foundation: tokens (light/dark/system theme), shadcn/ui
  components, app shell (sidebar + mobile sheet), shared states, dev
  styleguide; dashboard, CSV import and auth moved onto it
  (docs/plans/task-3a-design-foundation.md).
- [x] 3. Product list with status: derived status, unaccent search, URL
  filters, table + mobile cards (docs/plans/task-3b-product-list.md). Prices
  shown in RON until shops get a currency setting.
- [x] 4a. Streamed generation + usage limits (service, SSE route, attempts
  table, daily quotas, spend-limit errors; effort low, max_tokens 4000;
  docs/plans/task-4-product-page.md)
- [x] 4b. Product page UI (live streaming view, cancel, remaining count,
  error states; back link keeps the list filters; docs/plans/task-4-product-page.md)
- [x] 6. Review: edit, approve, regenerate, history
  (docs/plans/task-6-review.md). Order from here: 6 → 6b → 7 → 5, so the
  core flow import → generate → approve → export is complete first.
  Migration 0008 (description source, parent_id) was applied on Neon from
  feat/review before merge, on 2026-11-20: additive, the old production code
  kept working; the existing production rows backfilled as 'generated'.
- [x] 6b. Prompt v2 (before the demo). Fix what the 4a measurement showed
  (RO, effort low). Done: before/after in docs/measurements/prompt-v2.md
  (fixed: price/SKU, category in the title, lists repeating the bullets,
  formal address, usage instructions; reduced: talk about the data, shop
  voice, the name in every field; left: agreement slips and an invented
  word in a few outputs):
  - Price and SKU / product code written into the bullets and text
    ("Cod produs ANI-0197", "Preț: 21.90 lei"), with an inconsistent price
    format (21.90 vs 396,90).
  - Meta-commentary about the source ("Din descrierea produsului reținem
    că…").
  - Shop filler ("vă recomandăm să ne contactați", "Vă mulțumim că ați
    ales…", "consultă eticheta").
  - Invented usage instructions and general claims not in the data
    ("aplică o cantitate mică… masează până la absorbție", "extract de
    gălbenele", "un loc sigur").
  - "tu" vs "dumneavoastră" mixed within one description: make it one
    per-shop setting.
  - Category appended to the title ("… | Îngrijirea corpului").
  - Missing definite article at the start of a sentence ("Cremă de mâini …
    este" → "Crema de mâini …") and similar grammar slips ("datorită
    aspectului … și a utilizării").
  - Bullets repeated inside the long description.
  - Product name repeated in every field.

  Check: `npm run ai:measure` before and after, with the seed shop set to
  RO (same 3 products), comparing tokens, validity and the outputs.
- [x] 7. Shopify CSV export. Since 6b the long description has no lists by
  design, so the Shopify body (Body HTML) must include the bullets. Done:
  export page + GET /api/export/shopify; the importer now also reads
  Shopify's current column names ("URL handle"). Migration 0009 must be
  applied on Neon before merge.
- [ ] 7b. **Required before the demo:** import the exported file into a
  Shopify development store (not tested yet; there is no store). Check:
  the import finishes without errors with "Overwrite products with matching
  handles"; existing products are updated, none duplicated; variants,
  prices, stock and images are untouched; Titles unchanged; ș/ț intact in
  the description and SEO fields.
- [ ] 5. Photo input (vision)
- [ ] 8. Playwright MCP set up in Claude Code (claude mcp add playwright),
       then Playwright e2e for the flows + 50-product acceptance run
- [ ] Milestone: demo recording + first LinkedIn post

## Later (not Phase 1)
- Shopify export: the short description as a metafield column
  ("Short description (product.metafields.custom.short_description)"),
  which needs the metafield defined in Shopify and shown by the theme.
- Shopify export: the Title column is the Title from the last imported
  Shopify export, so a product renamed in Shopify since then would be
  renamed back. Fixed for good by the Shopify API (Phase 4); until then
  the export page says to export right after a fresh import.
- Per-shop form of address (`address_form`: tu / dumneavoastră, RO only):
  additive migration, a dashboard select next to the description language,
  read by the service like the language. Prompt v2 uses "tu" for everyone.
- Run the description checks (src/server/prompts/description-checks.ts) on
  every generation and store the flags on the attempt as non-blocking
  warnings (not in the retry flow).
- Prompt v2 leftovers (docs/measurements/prompt-v2.md): with very little
  data the model sometimes says data is missing ("datele disponibile sunt
  limitate"); agreement slips ("datorită formei … și a materialelor") and an
  invented word ("pensat"); adaptive thinking switched on in 2 of 12 v2
  runs (+3–5 s to the first delta). Candidates for the Phase 2 evals.
- e2e flake: tests/e2e/description-language.spec.ts failed once (a
  toHaveValue check) on the dev server's first compile during Task 6; it
  passed on rerun and 4/4 alone. Look at it when e2e goes into CI (Task 8).
- Output with no text after sanitizing fails without the one Zod retry
  (check runs in save(), not in ai.ts validation); revisit only if it shows
  up in measurements / Prompt v2.
- ~~Track token usage for failed generations too~~ (done in 4a:
  generation_attempts).
- Pricing table in code (USD per million tokens, with a checkedAt date);
  compute and store the cost at save time; unknown model → warning + null.
- ~~Log attempts, stop_reason and usage per attempt~~ (done in 4a:
  generation_attempts, per generation with api_calls; first real call was
  1,343 input / 1,776 output tokens at default effort).
- Prompt quality notes from the first real output: hedging ("este descris
  ca fiind"), product name repeated in every field, bullets duplicated in
  the <ul>, informal "tu" (future brand-voice setting). All of these are
  now in task 6b.
