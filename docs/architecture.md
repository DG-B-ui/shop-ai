# Architecture

Technical decisions for the project and the reasons behind them.
Rules Claude Code must follow live in `CLAUDE.md`; this file explains the *why*.
Update it whenever a decision changes, adding a line to the decision log at the end.

## Overview

A full-stack Next.js app that generates Romanian product descriptions for small online shops.
All business and AI logic lives in one services layer; the UI (and later the REST API and the MCP server) only call it.

```
Shop owner        ──→  UI (Next.js pages, server actions)  ──┐
n8n (later)       ──→  REST API /api/v1 + API keys         ──┼──→  src/server/services/
Claude (later)    ──→  MCP server                          ──┘           │
                                                          ┌──────────────┴──────────────┐
                                                          ↓                             ↓
                                                 PostgreSQL (Drizzle)          Anthropic API (via ai.ts)
```

## Stack

| Area | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router) + TypeScript | Existing experience; frontend and backend in one repo |
| Database | PostgreSQL | Standard; pgvector for embeddings in Phase 3 |
| DB hosting | Local Docker (dev), Neon (production) | Free; same Postgres everywhere, only `DATABASE_URL` differs |
| ORM | Drizzle | TypeScript schema, SQL-like queries, good pgvector support |
| Auth | Better Auth (email + password) | TypeScript-first, integrates with Drizzle |
| AI | Anthropic TypeScript SDK | Official SDK |
| Validation | Zod | User input and Claude's structured output |
| Tests | Vitest (unit/integration), Playwright (e2e) | Fast, TypeScript-native |
| Hosting | Vercel Hobby | Free for a non-commercial portfolio project |
| CI | GitHub Actions | typecheck + lint + test on every push |
| i18n | next-intl, locale in the URL (`/ro`, `/en`) | App Router support, typed message keys, locale-aware navigation |
| UI | Tailwind CSS v4 + shadcn/ui (Radix), lucide icons, sonner toasts | Accessible primitives whose code we own; one token set for both themes |

## Folder structure

```
src/
  app/                 Next.js pages and route handlers (thin: no business logic)
    globals.css        design tokens (light + dark), Tailwind theme
    [locale]/
      (public)/        home, sign-in, sign-up (site header)
      dashboard/       app shell layout, pages, error boundary
      dev/styleguide/  every component and state; 404 in production
  components/          UI components
    ui/                shadcn/ui components, restyled through tokens only
    app-shell/         sidebar, mobile sheet, header, user menu, nav items
    states/            empty, error, loading skeletons, spinner
    theme/             theme script, provider, toggle
  server/
    services/          ALL business and AI logic
      ai.ts            the only place that calls the Anthropic SDK
      importers/       one importer per input format → internal Product type
        __fixtures__/  sample CSVs for importer tests
    db/
      schema.ts        Drizzle schema
      index.ts         DB client
  lib/                 shared helpers, Zod schemas
  i18n/                next-intl routing, request config, navigation, API locale
messages/              ro.json, en.json (all user-facing UI strings)
scripts/
  seed.ts              imports data/seed-products.csv through the CSV import service
  screenshots.mjs      UI screenshots at 375/768/1280px, light and dark
  save-session.mjs     saves a logged-in Playwright session for screenshots (.auth/, ignored)
  data/
    seed-products.csv  ~200 mock products in Shopify CSV format
tests/e2e/             Playwright tests
docs/                  roadmap.md, PRD.md, architecture.md, design-direction.md, plans/
```

## Key rules

1. **Services layer:** route handlers, server actions, the future API and MCP server only validate input and call a service.
2. **One AI wrapper:** every Claude call goes through `src/server/services/ai.ts`, so the model can be changed, mocked or logged in one place.
3. **Validate at the edges:** Zod on all user input and on every structured response from Claude.
4. **Secrets:** API keys only in `.env.local` (never committed); `.env.example` lists the variable names.

## Environments

| | Database | Claude model | Where it runs |
| --- | --- | --- | --- |
| Local dev | Postgres in Docker | Haiku while building, Sonnet to judge quality | your machine |
| Tests | Postgres in Docker | mocked (no real calls) | your machine, GitHub Actions |
| Production | Neon | Haiku for now (`ANTHROPIC_MODEL`); Sonnet once pilot users or Phase 2 evals justify it | Vercel |

## Testing strategy

- Unit tests next to each service file (`foo.ts` → `foo.test.ts`), Claude always mocked.
- Playwright e2e test for every user-facing flow.
- Evals (Phase 2) are the only tests that call the real API; run them manually.

## Open decisions

- Background jobs for bulk generation: Inngest or Trigger.dev (decide in Phase 2).
- Embedding model details (decide in Phase 3; Voyage AI planned).

## Decision log

| Date | Decision |
| --- | --- |
| 2026-10-21 | Stack chosen: Next.js, Drizzle, Better Auth, Neon + local Docker, Vercel |
| 2026-10-28 | Product input goes through importers (`src/server/services/importers/`), one per format, mapping to an internal `Product` type; Shopify CSV first. Seed data is a Shopify CSV loaded through the same importer. UI text is Romanian. *(Superseded 2026-11-11: one CSV importer covers Shopify and generic files; UI text is RO + EN since 2026-11-06.)* |
| 2026-10-28 | Database driver is postgres-js (`postgres`) for both local Docker and Neon, so dev and production use the same code path. Schema changes are committed SQL migrations (`drizzle-kit generate` + `migrate`), never `push`, so every change is reviewed and repeatable. DB integration tests run against a separate `shop_ai_test` database. |
| 2026-10-29 | CSV parsing uses `csv-parse` (sync API), which handles quoted multi-line fields, `""` escapes and the BOM. Zod is a direct dependency instead of relying on the copy pulled in by the Anthropic SDK. `Product.price` is a normalised decimal string (`"49.90"`), matching how Drizzle maps `numeric(10,2)` and avoiding float rounding. |
| 2026-10-29 | TypeScript scripts (`scripts/`) run with `tsx`, a direct devDependency, because Node's built-in type stripping cannot resolve extensionless relative imports or the `@/` alias. |
| 2026-10-29 | `upsertImportedProducts` counts inserted vs updated rows with `RETURNING (xmax = 0)` on the `ON CONFLICT DO UPDATE` statement: one atomic statement, so a concurrent import cannot skew the counts the way a separate lookup of existing handles could. Re-imports update only imported fields and never touch generations. *(Superseded 2026-11-11: `upsertImportedProducts` was removed; `confirmImport` classifies rows inside one transaction and the counts come from that plan.)* |
| 2026-10-29 | Better Auth's tables (user, session, account, verification) are generated by its CLI into `src/server/db/auth-schema.ts` and re-exported from `schema.ts`, so the db client and drizzle-kit see them and they go through the same committed migrations. The generated file is not edited by hand. `shops.owner_id` references `user.id` (on delete cascade), stays unique and nullable (the seeded demo shop has no owner). |
| 2026-10-29 | Each new user gets their shop from Better Auth's `databaseHooks.user.create.after`, which only calls `createShopForOwner` in the shops service; the hook runs after the user insert commits. `createShopForOwner` is idempotent (`ON CONFLICT (owner_id) DO NOTHING`), so a retry or race never creates a second shop. |
| 2026-10-29 | Route protection is two layers: `src/proxy.ts` does a cookie-only `getSessionCookie` check as a fast redirect (no DB access), and every protected page or action validates the session on the server with `auth.api.getSession`. The proxy is never trusted as the auth check. |
| 2026-10-30 | Descriptions live in `product_descriptions` (replaces the unused `generations` table): one row per generation with a per-product `version`, fields `title` (SEO title), `shortDescription`, `longDescription` (HTML), `bullets`, `metaDescription`, plus model and token usage. `longDescription` allows only `p, h2, h3, ul, li, strong, em` and is sanitized on the server with `sanitize-html` (allowlist, no attributes); the prompt reads the same tag list. `ai.ts` gains `generateObject`: structured outputs from a Zod schema, local Zod validation (the API doesn't enforce every constraint), one retry with the validation errors, no retry on refusal or `max_tokens`, token usage summed across calls. The model comes from `ANTHROPIC_MODEL` (default `claude-haiku-5-5`). `generateDescription({ shopId, productId })` checks ownership in the service so every door inherits it. The migration is split into a drop (`0002`) and a create (`0003`) so `drizzle-kit generate` runs without interactive rename prompts. |
| 2026-11-06 | UI i18n with `next-intl`: locales `ro` and `en`, always in the URL (`localePrefix: "always"`); `/` and other unprefixed paths redirect by `NEXT_LOCALE` cookie, then Accept-Language, then `ro`. Pages live under `src/app/[locale]/` (the root layout) and the request config reads the locale from `next/root-params`, so pages stay prerendered under `cacheComponents` (`setRequestLocale` is deprecated). Messages are `messages/{ro,en}.json`, with `ro.json` as the source of typed keys. Route handlers sit outside `/[locale]` and cannot use root params, so they take the locale from the `NEXT_LOCALE` cookie (fallback `ro`) and translate with a plain `createTranslator`; the API response shape stays `{ error: string }`. `src/proxy.ts` sets `NEXT_LOCALE` from the URL locale on every document request (not on background router requests, which would reset it after a switch), so a direct `/en/...` visit makes API errors English. The UI language is independent of the per-shop description language. |
| 2026-11-06 | Description language is a per-shop setting, separate from the UI locale: a Postgres enum `description_language` (`ro`, `en`) used by `shops.description_language` (default `ro`) and `product_descriptions.language`. The description column has no default, so every insert must state its language; migration `0004` was hand-edited to add it with `DEFAULT 'ro'` (backfilling existing rows) and then drop the default, keeping the snapshot equal to the schema. `generateDescription` keeps its `{ shopId, productId }` signature and reads the language from the shop, so every door (UI, REST, MCP) gets the same behaviour; there is no per-request override yet. One system prompt per language (`Record<DescriptionLanguage, string>`): the Romanian prompt is unchanged, and the English one has the same structure and limits, no diacritics rule, and translates generic Romanian product words while keeping brands, model names and codes. The owner changes the setting from a dashboard form that posts to a Server Action; `updateDescriptionLanguage` updates by `owner_id`, so it can only reach the caller's own shop. Server Actions cannot read `next/root-params`, so the action takes the UI locale from the `NEXT_LOCALE` cookie, like the route handlers. |
| 2026-11-11 | CSV import (Phase 1 task 2): one pure parser (`importers/csv.ts`, replaces the Shopify-only importer) for Shopify exports and generic product CSVs, behind `previewImport` / `confirmImport` in `services/csv-import.ts`. Parsing stays on `csv-parse` (no papaparse/iconv-lite): the delimiter (`,` or `;`) is the one more frequent in the header line outside quotes; a UTF-8 BOM is stripped; bytes that are not valid UTF-8 are decoded with Node's built-in `TextDecoder("windows-1250")`; ş/ţ are never normalised. Columns are auto-mapped from Shopify headers and RO/EN aliases (headers compared without diacritics) and can be overridden per column. Shopify variant rows are collapsed by Handle before validation (product data from the first row with a Title, SKU and price from the first variant). Prices accept a dot or a comma. Limits: 2 MB, 1000 non-blank data rows. Matching: by SKU first, then by an explicit Handle column; handles generated from the name never match and are de-duplicated against the shop (`-2`, `-3`…); a file without SKU and Handle columns gets a non-blocking `noMatchKey` warning because re-importing it duplicates. Updates write only mapped fields (plus `source`, `raw`), never the handle or `product_descriptions`. A partial unique index on `products (shop_id, sku) WHERE sku IS NOT NULL` (migration `0005`) backs SKU matching; a unique violation from a concurrent import becomes `ImportConflictError`. Preview and confirm are stateless: the client keeps the file and sends it again, and confirm re-parses and re-classifies it inside one postgres-js transaction. The service returns issue codes, not text; the UI translates them (`CsvImport.errors.*`, `CsvImport.warnings.*`). Uploads go through Server Actions with `serverActions.bodySizeLimit: "3mb"` so the 2 MB check returns a translated error. |
| 2026-11-11 | Design foundation (Phase 1 task 3a; direction and plan in `docs/design-direction.md` and `docs/plans/task-3a-design-foundation.md`): direction A ("focused workspace": zinc neutrals, Geist with `latin-ext`, compact density, sidebar) with a terracotta accent. **Components:** shadcn/ui (Radix, unified `radix-ui` package) copied into `src/components/ui/` and restyled through tokens only; `components.json` is hand-written and components come from `shadcn add` (no `init`, which pulled in unapproved packages). Native `<select>` (styled `NativeSelect`) instead of the Radix Select, so forms work without JavaScript and e2e tests keep `selectOption`. **Tokens:** CSS variables in `globals.css` for light (`:root`) and dark (`[data-theme="dark"]`), exposed via `@theme inline`; no palette classes or hex values in components. Status tints are precomputed hex (no `color-mix`, whose generated fallback was the full status color); `globals.test.ts` checks every theme-dependent token is redefined for dark. Destructive is a cool rose-crimson, outline by default, filled with a deep red only on hover and in confirm dialogs, so it never reads as the accent. All text pairs AA, input borders and focus ring 3:1. **Theme:** light / dark / system (default), stored in `localStorage` (not a cookie, which would make prerendered pages dynamic), applied by an inline `<head>` script before first paint (`data-theme` on `<html>`, `suppressHydrationWarning`), kept in sync by `ThemeProvider` (`useSyncExternalStore` over storage, other tabs and the OS setting). No `next-themes`. **Layout:** public pages in a `(public)` route group with the site header; `/dashboard/*` in an `AppShell` (fixed sidebar from `lg`, hamburger + sheet below, 44px touch targets below `md`) whose session-dependent header parts stream in Suspense. A dev-only `/[locale]/dev/styleguide` (404 in production) shows every component in both themes. |
| 2026-11-12 | A Vercel production build shipped CSS compiled from a stale `globals.css`: the current utilities, but the pre-redesign tokens (no `--primary`, no dark theme). Local clean builds were correct, and so were local builds on a warm cache, so the stale input most likely came from state carried between Vercel builds: Turbopack's persistent build cache in the restored `.next/cache` (on by default in Next 16.4). The `@tailwindcss/turbopack` loader also reuses a compiled stylesheet per file until the file's mtime changes, which matches the stale CSS seen twice in `next dev`. Fix: `experimental.turbopackFileSystemCacheForBuild: false` (builds start cold), and `npm run build` now runs `scripts/check-built-css.mjs`, which fails the build if the built CSS lacks any token declared in `globals.css`, the dark theme block, or token utilities (`.bg-primary`, `.bg-card`…), so a broken stylesheet can't silently reach production. Moving Tailwind to the officially supported PostCSS integration (`@tailwindcss/postcss`) would replace the custom loader; not done yet. |
| 2026-11-12 | Product list (Phase 1 task 3b; plan in `docs/plans/task-3b-product-list.md`): `listProducts` / `getProduct` in `services/products.ts`, scoped to the session's shop. A product's description status is derived, not stored: `approved` if an approved version exists, `draft` if any version exists, else `none`, with two correlated `EXISTS` over existing `product_descriptions.product_id` indexes, so no new index and nothing to keep in sync. One aggregate query returns the shop total and per-status counts for the current search; a second returns the page (both in parallel; a page past the end is clamped and re-read). "Last updated" is the later of the product's and its newest description's `updated_at`. Search is case- and diacritic-insensitive with Postgres `unaccent` (migration `0006`, `CREATE EXTENSION`), `unaccent(name|sku) ILIKE unaccent('%q%')` with LIKE wildcards escaped; it matches both ș/ț and ş/ţ. No search index: queries are already limited to one shop; an immutable `unaccent` wrapper + `pg_trgm` index is the upgrade path. A normalized search column was rejected because every write path would have to maintain it. List state (q, status, page, sort) lives in the URL, parsed with per-field Zod fallbacks (`src/lib/product-list-params.ts`); page size is fixed at 25. Prices are shown in RON until shops get a currency setting. Dev-only `npm run db:seed:descriptions` adds canned descriptions (no Claude calls) to the seed shop so all three statuses can be reviewed. |
| 2026-11-12 | Streamed generation and usage limits (Phase 1 task 4a; plan in `docs/plans/task-4-product-page.md`). **Streaming:** `ai.ts` gains `streamObject`, which keeps Task 1's structured-output request (same prompt, schema and retry rules) but uses `client.messages.stream`. The JSON arrives as text deltas, in schema field order. A tolerant partial-JSON parser of our own (`services/partial-json.ts`) turns the growing buffer into a partial object, and the service sends only field-level deltas (`append`/`set`, `src/lib/description-stream.ts`), batched to about one every 50 ms. The SDK's vendored partial parser was rejected because it drops strings that are still being written. A tool with `input_json_delta` was rejected because forced `tool_choice` returns a 400 on Sonnet 5.5 and Opus 5.5 ([errors](https://platform.claude.com/docs/en/api/errors#forced-tool-use-not-supported)). The validation retry also streams, announced by a `retrying` event. **Thinking:** `output_config.effort: "low"` and `max_tokens: 4000`, with `thinking` left unset (adaptive). Effort is the documented lever for less thinking on Haiku 5.5, and it works on Sonnet/Opus 5.5 too; `thinking: disabled` returns a 400 on both ([effort](https://platform.claude.com/docs/en/build-with-claude/effort), [thinking cannot be disabled](https://platform.claude.com/docs/en/api/errors#thinking-cannot-be-disabled)). Thinking counts toward `max_tokens` ([steering thinking](https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost#cost-control)), and Task 1's default effort used up to 1,400 of 2,000. Measured on 3 seed products with `npm run ai:measure` (Haiku 5.5): output 900–1,259 → 311–472 tokens, thinking 522–811 → 0, time to the first delta 3.3–5.3 s → 0.6–0.8 s, total 4.9–6.8 s → 1.9–2.8 s, all valid without a retry, with comparable quality. **Transport:** `POST /api/products/[productId]/descriptions/stream` returns server-sent events (`started`, `delta`, `retrying`, `done`, `error` with a public code) read with `fetch`, not `EventSource` (POST, abortable). Errors before the stream (401/400/404, 429 quota) stay JSON. The request's abort signal and the stream's `cancel()` abort the Claude request, and nothing is saved. **Errors:** typed SDK errors map to codes. Spend limits are detected explicitly and never retried: a 400 `invalid_request_error` whose message starts with "You have reached your specified workspace API usage limits" or "…specified API usage limits", and the tier cap, a 429 with `error.details.error_code: "enforced_spend_limit_reached"` ([rate limits](https://platform.claude.com/docs/en/api/rate-limits#setting-your-own-spend-limit)). **Limits:** every attempt is a `generation_attempts` row (migration `0007`), with status, model, input/output/thinking tokens, API calls, stop reason, error code and the saved description. That also covers the "track tokens for failed generations" and "log attempts per call" items. Daily limits per user and for the whole app (`GENERATION_DAILY_LIMIT_PER_USER`/`_GLOBAL`, default 10/200, per calendar day in Europe/Bucharest via `Intl`) count attempts of every status, so failing or cancelling can't get around them. Foreign keys are `set null`, so deleting a product or an account never lowers the count. The check and the insert of a pending row run in one transaction behind `pg_advisory_xact_lock` on a single key: the global cap spans all users, so a per-user row lock wouldn't do. It is held for milliseconds, never during the API call, and works through Neon's transaction-mode pooler. Rejected: `SERIALIZABLE` with retries, and a separate counters table. Sample descriptions are never attempts, so they don't count. `generateDescription({ userId, shopId, productId })` now needs the user for the limits and stays as the non-streaming door. Prices used for estimates: Haiku 5.5 $0.10/$0.50 and Sonnet 5.5 $2/$10 per MTok ([pricing](https://platform.claude.com/docs/en/about-claude/pricing)), so a generation is about $0.0003 on Haiku at the measured token counts. |
