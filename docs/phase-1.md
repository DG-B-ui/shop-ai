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
- Photo input (task 5): an optional "Use photo" checkbox per generation,
  shown only for a product with a usable image, **off by default** (owner's
  decision after the measurement: with the photo, Haiku invented details in
  9 of 24 runs against 0 of 8 text-only; docs/measurements/vision.md). Only
  the product's existing image URL, no uploads. The server fetches it (not
  the API's url source: we control size and cost, see failures before the
  call, and it works on every platform), with an SSRF guard (http(s), ports
  80/443, every resolved address public and pinned for the connection,
  redirects re-checked, at most 3; 5 s, 10 MB, Content-Type plus magic
  bytes), resizes it with sharp 0.35.5 to 512 px on the long side (picked by
  measurement) and sends it as base64 JPEG before the text. The CSV data
  wins: mirrored RO/EN photo rules, added to the system prompt only when a
  photo is sent. A photo that can't be used never fails the generation: it
  continues text-only with a localized notice. Quota unchanged (one
  generation = one slot). Recorded: generation_attempts.photo_status
  (off/used/failed), photo_url, photo_error, photo size, bytes and estimated
  tokens; product_descriptions.photo_used (migration 0010, additive). The
  seed shop's picsum.photos images count as "no image" (no checkbox, nothing
  fetched) until Task 7.5 gives the demo shop real photos. Description checks
  now match phrases as whole words only, and a photoMention check flags talk
  about the photo.
- Public demo shop (task 7.5, part B): a read-only shop at /[locale]/demo
  instead of a shared demo account, so a visitor sees list → product →
  versions → export without signing up and nothing they do can spend API
  credits or change data. Read-only in three layers: the demo pages call
  only read services with the demo shop's id; every write service (generate,
  edit, approve, unapprove, CSV preview/confirm) throws DemoShopReadOnlyError
  for it before writing or reserving quota, and the doors answer 403 /
  "readOnly"; the schema (migration 0012, additive) allows one demo shop
  (`shops.is_demo`, partial unique index) and no owner for it (CHECK), so no
  session can ever resolve to it. The data is committed
  (scripts/data/demo-shop/): products and photo credits, descriptions
  generated once with Haiku 5.5 (Prompt v2, text only) and reviewed by hand,
  plus three hand edits (edits.json, before/after in descriptions.review.md).
  `npm run db:seed:demo` replaces only the demo shop's products in one
  transaction, with ids derived from "casa-livezii:" + handle (+ version),
  so reseeding never breaks shared links. Product components take a
  `routes` argument (dashboard or demo) so a demo link can't lead into the
  dashboard. Later: tune the bulletsRepeated check or the prompt (it fires on
  almost every product: the prose restates the bullets).
- Invite-only sign-up (task 7.5, part A): sign-up needs an invite code,
  checked and used up on the server in Better Auth's
  `databaseHooks.user.create.before` (not only in the UI). Codes live in
  `invite_codes` (code, note, max uses, uses, optional expiry; migration
  0011, additive) rather than an env var list, so each person can get their
  own code with its own limits, and `invite_code_redemptions` records which
  account used which code. Redeeming is one conditional UPDATE, so two
  sign-ups can't take the last use. Unknown, expired and used-up codes give
  one error (INVITE_CODE_INVALID), a missing one INVITE_CODE_REQUIRED; both
  are 400 (Better Auth turns a 403 into a fake success once email
  verification is on). A taken email is rejected before the hook, so it
  doesn't cost a use. Codes are 10 characters of Crockford base32, stored
  normalized in plaintext, typed with or without dashes. Created with
  `npm run invite:create` (no admin UI); scripts refuse a remote database
  unless `--allow-remote=<exact host>` is given. Existing accounts and
  sign-in are unchanged. Email verification is still a TODO (no email
  provider yet).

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
  docs/plans/task-4-product-page.md). 0 blocks generation (0 left); it does
  not remove the limit. Use a large number (e.g. 100000) for local runs.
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
- [x] 7. Shopify-compatible CSV export (the Shopify import format; not yet
  imported into a real store, see 7b). Since 6b the long description has no lists by
  design, so the Shopify body (Body HTML) must include the bullets. Done:
  export page + GET /api/export/shopify; the importer now also reads
  Shopify's current column names ("URL handle"). Migration 0009 must be
  applied on Neon before merge.
- [ ] 7b. After the first post: import the exported file into a Shopify
  development store (not tested yet; there is no store). Until then the
  export is described as a "Shopify-compatible CSV", never as tested on
  Shopify. Check:
  the import finishes without errors with "Overwrite products with matching
  handles"; existing products are updated, none duplicated; variants,
  prices, stock and images are untouched; Titles unchanged; ș/ț intact in
  the description and SEO fields.
- [x] 7.5. Demo safeguards, so the app can be shared publicly without
  strangers spending API credits. Part A (invite-only sign-up) done:
  `invite_codes` + `invite_code_redemptions`, server-side check in the
  sign-up hook, invite code field and "how to ask" note on the sign-up
  page, `npm run invite:create`. Migration 0011 must be applied on Neon
  before merge. Part B done: the public read-only demo shop "Casa Livezii"
  at /[locale]/demo (20 products, CC0/public-domain Wikimedia Commons
  photos, 25 pre-generated description versions in every state, the
  Shopify export), linked from the home and sign-up pages; no account, no
  generation. A headless walkthrough (scripts/demo-walkthrough.mjs) goes
  home → list → product → older version → export → CSV in 22 s with 3 s of
  reading per step. Migration 0012 and `db:seed:demo -- --allow-remote=<host>`
  must run on Neon before merge.
- [x] 5. Photo input (vision). Done: fetch + resize service, photo rules,
  checkbox (off by default) and notice, attempt/version records, measured on
  4 fixture products with matching photos (scripts/data/vision-fixtures/,
  docs/measurements/vision.md). Migration 0010 must be applied on Neon
  before merge.
- [x] 8. Playwright MCP set up in Claude Code (claude mcp add playwright),
  then Playwright e2e for the flows + 50-product acceptance run. Done:
  - e2e runs on its own dev server (port 3100) against a local fake
    Anthropic server (tests/e2e/fake-anthropic/), so generation goes through
    the real route, service and database with no real API call. New specs:
    core flow (sign-up → import → generate → edit → approve → regenerate →
    export), review (?v=N, edit from a version, unsaved-changes dialog for
    links and sign-out), a failed generation (529 → retry), demo write
    doors (401 anonymous, 404 signed in, demo unchanged).
  - Tests: 936 unit, 268 DB, 34 e2e (13 files).
  - Acceptance run (`npm run ai:acceptance`, docs/measurements/acceptance-50.md,
    Haiku 5.5, effort low, text only, 50 seed products stratified by source
    length): 50/50 succeeded, all `end_turn`, no retries; $0.026 in total
    ($0.0005 per product); first delta median 1.3 s, p95 6.4 s; adaptive
    thinking in 7/50 runs (median first delta 5.5 s with it, 1.2 s
    without). Check flags: bulletsRepeated 26, nameRepeated 8, addressForm
    6, categoryInTitle 6, sourceMention 2 (heuristics, not read by eye yet).
    Matches the generation_attempts rows.
- [x] 9. UI polish:
  - Tester onboarding (part 1):
    - [x] A sample CSV on the import page (public/samples/produse-exemplu.csv):
      8 made-up products (invented brands, 3 categories, varied
      descriptions, one with variants) in Shopify's current export format
      with URL handles, so a tester can go import → generate → edit →
      approve → export without their own data. Unit and DB tests import it
      through the real service and export every product once approved.
    - [x] Invite links: /[locale]/sign-up?code=… fills the code in
      (normalized, shown as XXXX-XXXX-XX); the server check is unchanged
      and the page stays prerendered.
    - [x] Signed-in users are sent from /sign-in and /sign-up to the
      dashboard: in the proxy (session checked only there and only with a
      cookie; a stale cookie is cleared instead of looping), plus a client
      check on the auth pages for Back, which shows a kept page with no
      request.
    - Testers' invite code: one shared code, 10 uses, 30 days, created on
      Neon with `npm run invite:create -- --note "Testeri" --max-uses 10
      --expires-days 30 --allow-remote=<host>`; shared as
      `/ro/sign-up?code=<code>`. The code itself is not written here.
  - Landing page (part 2):
    - [x] A real landing page instead of the bare home (RO and EN, static):
      hero, the problem, the 3 steps with demo-shop screenshots (light and
      dark, cropped to the part that tells the step, with mobile crops below
      lg), a before/after from the Casa Livezii demo shop (the teapot, read
      from the committed fixtures), CTAs (demo shop, sign-up with an invite code, a
      code on LinkedIn), footer with the author credit (source link behind
      `SHOW_SOURCE_LINK`, off while the repo is private).
    - [x] /[locale]/privacy: what is stored, who processes it (Anthropic,
      Vercel, Neon), cookies, deletion on request; linked from the footer
      and the sign-up page.
    - [x] Metadata: per-locale title and description, `metadataBase`
      (`BETTER_AUTH_URL`), Open Graph + Twitter card with a static
      1200×630 image per locale (public/og/, `npm run landing:images`),
      hreflang ro/en/x-default; the dashboard is noindex.
    - [x] Model names in the UI as people read them ("Claude Haiku 5.5",
      `src/lib/model-name.ts`), in the dashboard and the demo.
    - Tests: `tests/e2e/landing.spec.ts` (replaces home.spec.ts).
    - Before merge: check that `BETTER_AUTH_URL` on Vercel is the
      production URL (the OG and hreflang URLs come from it).
  - UI polish (part 3):
    - [x] Onboarding: an empty shop shows three steps on the dashboard and
      the product list (import a CSV or download the sample → generate →
      approve and export), with links to the import page and the sample.
      With products, the dashboard shows the next step with real counts
      (products without a description, then drafts to approve, then the
      export), from one counts query (`countProducts`, the counts of
      `listProducts` without rows; `src/lib/next-action.ts`).
    - [x] A drag-and-drop zone for the CSV upload: drop or click, a real
      file input inside (keyboard and label kept), the file name once
      chosen, a clear state for a file that is not a CSV (new `notCsv`
      code, checked on the client and in the actions, `src/lib/import-file.ts`)
      or over 2 MB; the sample link stays in the zone. While the import page
      is open, a file dropped outside the zone is ignored instead of opening
      in the browser.
    - [x] The import preview as stacked cards below md (`ListCard`, which
      now takes no `href` for cards that aren't links, and a `footer` for
      the issue strip); the table stays from md.
    - [x] RO/EN in the public and demo headers below md: one globe button
      with a menu; the RO/EN links from md. The app shell is unchanged.
    - [x] Toasts at the top below md (they covered Aprobă / Editează after
      "Descriere generată"); checked at 375 for generated, approved,
      unapproved, setting saved and import done.
    - [x] Product page tab title = the product name ("… · shop-ai" in the
      dashboard, "… · Magazin demo" in the demo); one product load per
      request for the title and the page (React `cache`).
    - [x] Interaction audit: the dashboard's sign-out button shows a spinner
      and "Se iese din cont…" while pending. Everything else already had
      pending states, focus return and the streaming caret.
    - [x] Styleguide: landing pieces, the public header and footer, the
      onboarding steps and next-step cards, the drop zone states and the
      preview cards.
    - Tests: 997 unit, 273 DB, 77 e2e (new: onboarding, import-drop-zone,
      import-mobile, product-title, mobile-toast; landing covers the mobile
      language menu).
    - Follow-up: switching language drops the query string (`?v=`, list
      filters), because the switcher links to the pathname only; keeping it
      needs `useSearchParams` and a Suspense boundary on the static public
      pages.
- [ ] Milestone: first LinkedIn post (no video; the public demo shop and
  tester accounts show the app)

## Bugs to fix
- [x] Auth forms kept their state after sign-out (fixed 2026-12-02,
  `tests/e2e/auth-state.spec.ts`). Cause, confirmed with Playwright MCP:
  Cache Components keep up to 3 routes alive in a hidden `<Activity>`, and
  the forms' inputs are uncontrolled, with `pending` reset only on error.
  After a successful sign-in, the hidden page kept the email, password,
  invite code and `pending=true`, and the client-side sign-out brought it
  back as it was. The same thing left the dashboard's "Ieși din cont" disabled
  after signing in again. Fix:
  - The forms empty themselves and reset `pending` when Activity hides them
    (`useResetWhenHidden`, a ref cleanup; only a form typed in or submitted,
    because dev StrictMode runs the cleanup once on mount).
  - Sign-out is a full page load (`window.location.assign`), which drops
    every kept route of the signed-out user.
  - The submit stays disabled until the form hydrates, and both forms are
    `method="post"`. A cold page submitted before hydration did a native
    GET with the password in the URL, and every sign-in after sign-out is
    now a cold page.
  - The unsaved-changes guard lets a confirmed sign-out unload without the
    browser's own prompt.
- [x] Mobile nav sheet stayed open after "Continuă editarea" (fixed
  2026-12-02, `review.spec.ts`, 375 px). Cause: the guard's capture-phase
  click handler also called `stopPropagation()`, so the link's `onClick`
  (which closes the sheet) never ran, and the dialog returned focus to a
  link that was gone. Fix:
  - `preventDefault()` only; Next's Link skips navigating a prevented
    click.
  - The dialog returns focus to the editor field used last.

## Later (not Phase 1)
- Acceptance flags to read: addressForm 6/50 and categoryInTitle 6/50
  (both 0 in Prompt v2, n=12), nameRepeated 8/50, sourceMention 2/50. Read
  the flagged outputs before touching the prompt.
- Not-found pages return HTTP 200: with streaming, the status is sent
  before `notFound()` runs (seen on /dashboard/products/<id of another
  shop>), so the not-found UI comes with a 200.
- Sign-up says when an email already has an account, which reveals
  registered emails (limited by the invite-only sign-up). Revisit with
  email verification.
- `next dev` flake under 4 e2e workers: "Unexpected end of JSON input"
  (once as "Failed to generate static paths for /[locale]/sign-up"),
  failing about 1 test in 6 full runs. Fix before e2e goes into CI,
  probably by running e2e against `next build` + `next start` (the
  styleguide specs need a dev-only route, so they would need another home).
- `next dev` logs `Route "/[locale]/demo": Could not validate \`instant\`
  because an error prevented the target segment from rendering` (cause
  `NEXT_REDIRECT`) during e2e: /[locale]/demo only redirects to
  /[locale]/demo/products, and partial prefetching's instant validation
  treats the redirect as an error. Pre-existing (seen with the task 9
  part 3 changes stashed); tests pass. Look at it with the move to
  `next build` + `next start` for e2e.
- photo-input.spec.ts:48 (photo notice) timed out once in a full e2e run
  (76/77, Dec 9), passed 3/3 alone; likely load-related like the `next dev`
  flake.
- Photo-rule tuning (own task, before the photo default can go back on).
  What the task 5 measurement found (docs/measurements/vision.md): a
  material named from the photo (stool "din lemn" in 6/6 Haiku runs and on
  Sonnet 5.5), label text copied (flask: "Shuttle Wide Light & Compact",
  "text în limba japoneză"), talk about the photo ("Pentru că fotografia nu
  oferă…"), and adaptive thinking on every data/photo conflict (first delta
  3.6–6.7 s, about 2× the cost). Re-measure on the vision fixtures plus a
  new holdout; turn the default back on only if inventions are at the
  text-only level.
- Photo input: a "with photo" marker in the version history, and an
  optional per-shop default for the checkbox.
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
