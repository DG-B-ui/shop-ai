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
- [ ] 4. Product page + streamed generation
- [ ] 5. Photo input (vision)
- [ ] 6. Review: edit, approve, regenerate, history
- [ ] 7. Shopify CSV export
- [ ] 8. Playwright MCP set up in Claude Code (claude mcp add playwright),
       then Playwright e2e for the flows + 50-product acceptance run
- [ ] Milestone: demo recording + first LinkedIn post

## Later (not Phase 1)
- Track token usage for failed generations too (Phase 2 cost tracking).
- Pricing table in code (USD per million tokens, with a checkedAt date);
  compute and store the cost at save time; unknown model → warning + null.
- Log attempts, stop_reason and usage per attempt in generateObject
  (first real call: 1,343 input / 1,776 output tokens — unclear whether
  a retry happened).
- Prompt quality notes from the first real output: hedging ("este descris
  ca fiind"), product name repeated in every field, bullets duplicated in
  the <ul>, informal "tu" (future brand-voice setting).
