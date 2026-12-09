# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

shop-ai generates Romanian, SEO-friendly product descriptions for small online shops (later: product-search chatbot, Shopify sync, MCP server, review analysis). It is a portfolio project built in phases; see `docs/roadmap.md` for the phase plan and `docs/architecture.md` for the reasoning behind technical decisions. When a decision changes, update `docs/architecture.md` and add a row to its decision log.

Check `package.json` before assuming a dependency exists.

## Commands

```bash
npm run dev          # dev server on http://localhost:3000 (Turbopack)
npm run build        # production build, then scripts/check-built-css.mjs (fails if the built CSS lacks the design tokens)
npm run lint         # ESLint (flat config, eslint-config-next core-web-vitals + typescript)
npm run typecheck    # next typegen && tsc --noEmit
npm test             # Vitest unit tests, single run
npm run test:watch   # Vitest in watch mode
npm run test:e2e     # Playwright e2e tests (starts the dev server itself)
npx playwright install chromium   # once, before the first e2e run

docker compose up -d # local Postgres (pgvector/pgvector:pg17) with databases shop_ai and shop_ai_test
npm run db:generate  # generate a SQL migration in drizzle/ from src/server/db/schema.ts (commit it)
npm run db:migrate   # apply migrations to DATABASE_URL (from .env.local)
npm run db:studio    # Drizzle Studio
npm run db:seed      # load ~200 demo products (scripts/data/seed-products.csv, through the CSV import service) into the shop of SEED_OWNER_EMAIL's account (else an unowned "Magazin Demo" shop); localhost only, safe to rerun
npm run db:seed:descriptions   # canned sample descriptions (no Claude calls) for the same shop: ~1/3 draft, ~1/3 approved, rest none; localhost only, skips products that have descriptions
npm run db:seed:demo # the public read-only demo shop "Casa Livezii" (/[locale]/demo) from scripts/data/demo-shop/; replaces only its products, same ids every run; local only, for Neon set DATABASE_URL in the shell and add -- --allow-remote=<its host>
npm run demo:descriptions -- --yes        # REAL API, manual only (~$0.02): regenerates the demo descriptions into descriptions.draft.json + descriptions.review.md; reviewed by hand, then renamed to descriptions.json
npm run demo:descriptions -- --edits-only # reapplies edits.json (hand edits, before/after in the review file) without API calls
npm run demo:photos -- <dir>              # resizes downloaded demo photos (≤1200 px JPEG, no metadata) into public/demo/products/<handle>.jpg
npm run landing:images                    # dev server on :3000, demo shop seeded: landing step crops (public/landing/*.webp, RO/EN × light/dark × desktop/mobile, sizes in src/components/landing/landing-images.json) and OG images (public/og/og-<locale>.png, from /[locale]/dev/og-image); rerun after visible UI changes to the demo pages
node scripts/demo-walkthrough.mjs [--read-ms=3000]   # headless timed demo path (home → product → older version → export → CSV), fails over 60 s
npm run test:db      # DB integration tests (*.db.test.ts) against shop_ai_test; needs Docker
npm run invite:create -- --note "Ana" [--max-uses 1] [--expires-days 14] [--code X]   # sign-up is invite-only; prints the code. Local DB only; for Neon set DATABASE_URL in the shell and add --allow-remote=<its host>
npm run admin:delete-users -- --keep <email> [--yes]   # deletes every other account with all its data (sessions, shop, products, descriptions, attempts, invite redemptions) in one transaction; never the demo shop or invite codes; dry run with counts per table without --yes. Local DB only; for Neon set DATABASE_URL in the shell and add --allow-remote=<its host>
npm run ai:measure   # REAL API, manual only (~$0.01): compares generation settings on 3 seed products (tokens, time to first delta); localhost only

npm run screenshots:login   # save a logged-in session to .auth/session.json (SCREENSHOT_EMAIL, SCREENSHOT_PASSWORD); git-ignored, never commit
npm run screenshots -- /ro/dashboard/products "/ro/dashboard/products?q=sapun" /ro/dashboard/products/<id>   # screenshots at 375/768/1280px, light + dark, into screenshots/ (ignored); default page: /ro/dev/styleguide
                                           # pages behind login: set SCREENSHOT_STORAGE_STATE=.auth/session.json
```

Vitest runs unit tests colocated next to the code (`foo.ts` → `foo.test.ts`, matched by `src/**/*.test.ts`; config in `vitest.config.mts`). Playwright runs e2e tests in `tests/e2e/` (`playwright.config.ts`, Chromium only). CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests, migrations and DB tests on every push and pull request; e2e is not in CI yet.

DB integration tests live in `*.db.test.ts` files, are excluded from `npm test`, and run only under `npm run test:db` (`vitest.db.config.mts`). They use the `shop_ai_test` database from the committed `.env.test`, which holds only local Docker credentials. A global setup applies the migrations first (and refuses any database not named `*_test`), every table is truncated before each test, and files run one at a time. Schema changes always go through `db:generate` + committed migrations, never `drizzle-kit push`; extensions too (`npm run db:generate -- --custom --name=<name>`, e.g. `0006_unaccent` for diacritic-insensitive product search). The `shop_ai_test` database is created by `docker/initdb/` only when the volume is first created; with an older volume, run `docker compose down -v` once.

## Next.js version notes

- Next.js 16.4 / React 19.3. Read the bundled docs in `node_modules/next/dist/docs/` (`01-app/` for App Router) before writing Next.js code; APIs differ from older versions.
- `next.config.ts` enables `cacheComponents` and `partialPrefetching`, which change caching and data-fetching semantics; see `01-app/01-getting-started/08-caching.md` and `01-app/02-guides/adopting-partial-prefetching.md`.
- Tailwind CSS v4 is wired through a Turbopack loader rule (`@tailwindcss/turbopack`) in `next.config.ts`, not PostCSS. Theme tokens live in `src/app/globals.css` (`@theme inline`).
- Typed route helpers like `LayoutProps<"/">` are global types generated by Next.
- Path alias: `@/*` → `src/*`.

## Architecture rules

All business and AI logic lives once in `src/server/services/`. The UI (pages, server actions), the future REST API (`/api/v1`, per-shop API keys, used by n8n) and the future MCP server are thin "doors" that only validate input and call a service.

1. **No business logic in `src/app/`**: route handlers and server actions validate and delegate to a service.
2. **One AI wrapper**: every Anthropic API call goes through `src/server/services/ai.ts`, so the model can be swapped, mocked or logged in one place.
3. **Validate at the edges with Zod**: all user input and every structured response from Claude.
4. **Secrets** only in `.env.local`; `.env.example` lists the variable names.
5. **Tests never call the real Claude API**; it is always mocked. Only the evals (Phase 2) hit the real API, and they run manually.

Planned layout: `src/components/` (UI), `src/server/db/schema.ts` + `index.ts` (Drizzle schema and client), `src/server/services/importers/` (pure parsers mapping an input format to the internal `Product` type; `csv.ts` handles Shopify exports and generic product CSVs; test fixtures in `__fixtures__/`), `src/server/services/csv-import.ts` (preview + confirm of a CSV upload), `src/lib/` (shared helpers, Zod schemas), `scripts/seed.ts` (imports `scripts/data/seed-products.csv` through `previewImport` + `confirmImport`).

## UI and design system

Direction and final token values: `docs/design-direction.md`, `docs/plans/task-3a-design-foundation.md`.

- **Tokens only:** colors, radius and fonts are CSS variables in `src/app/globals.css` (`:root` = light, `[data-theme="dark"]` = dark), exposed through `@theme inline`. Components use token classes (`bg-card`, `text-muted-foreground`, `text-destructive`, `bg-success-muted`); never palette classes (`bg-green-100`) or hex values. A new theme-dependent token must be defined in both blocks (`src/app/globals.test.ts` checks it); keep text pairs AA and borders/focus 3:1.
- **Components:** shadcn/ui in `src/components/ui/`, added with `npx shadcn@<version> add <name>` (components.json is hand-written; don't run `shadcn init`), then restyled through tokens. Check what the CLI installs: it added unapproved packages once. Use `NativeSelect` (a real `<select>`), not a Radix Select. Use `focusRing` from `src/lib/utils.ts` for focus styles. Dialog and sheet need a translated `closeLabel`.
- **Shared pieces:** `PageHeader`; `src/components/states/` (`EmptyState`, `ErrorState` with retry, `LoadingState` + skeletons, `Spinner`); `StatusBadge` (always icon + label, never color alone); toasts via `toast` from `sonner`; `Pagination`; `ListCard` (`src/components/list-card.tsx`), the mobile counterpart of a table whose rows are links (render the table `hidden md:block` and the cards `md:hidden`; in e2e use `getByRole`, which skips the hidden one).
- **Destructive:** `variant="destructive"` is an outline button; `destructive-solid` only for the confirm button of a destructive dialog.
- **Landing and privacy:** `/[locale]` and `/[locale]/privacy` are static (no session, no DB); the before/after comes from the demo fixtures (`src/components/landing/landing-example.ts`). Public pages that set their own title also set Open Graph through `socialMetadata` (`src/lib/metadata.ts`). Footer links and flags live in `src/lib/contact.ts`.
- **Demo shop:** `/[locale]/demo/*` is public and read-only (own layout with banner and nav, no session). Product components and link helpers take a `routes` argument (`DASHBOARD_ROUTES` / `DEMO_ROUTES` in `src/lib/product-list-params.ts`); write services refuse the demo shop with `DemoShopReadOnlyError`.
- **Layout:** `/dashboard/*` pages render inside `AppShell` (`src/app/[locale]/dashboard/layout.tsx`): fixed sidebar from `lg`, hamburger + sheet below. Nav items are in `src/components/app-shell/nav-items.ts`. Public pages are in the `(public)` route group. Interactive controls are 44px tall below `md`.
- **Theme:** light / dark / system in `localStorage` (`src/lib/theme.ts`), applied by an inline script before paint; read it with `useTheme()` from `src/components/theme/theme-provider.tsx`. Never read the theme on the server (pages must stay prerendered).
- **Styleguide:** `/[locale]/dev/styleguide` shows every component and state (404 in production). Add new components there, and review UI with `npm run screenshots` in both themes at 375, 768 and 1280px.
- If styles look stale after editing `globals.css` while `next dev` runs, check the CSS the server actually serves: Turbopack has kept an outdated stylesheet after quick successive edits (a further content change to the file forces a rebuild).

## Auth

Better Auth, email and password. Protected pages and actions check the session on the server (`auth.api.getSession({ headers: await headers() })`); proxy is only a redirect.

- `src/server/auth.ts`: the single `betterAuth` instance (Drizzle adapter, `nextCookies()` last). Its `databaseHooks.user.create.after` only calls `createShopForOwner` (`src/server/services/shops.ts`): one account = one shop.
- Sign-up is invite-only: `databaseHooks.user.create.before` redeems the `inviteCode` body field through `src/server/services/invite-codes.ts` (errors `INVITE_CODE_REQUIRED` / `INVITE_CODE_INVALID`, always 400); tests sign up with a code (`TEST_INVITE_CODE` in `auth.db.test.ts`, `fillInviteCode` in `tests/e2e/helpers/invite.ts`).
- `src/server/db/auth-schema.ts`: the user, session, account and verification tables, generated by the Better Auth CLI and re-exported from `schema.ts`. Don't edit it by hand; after changing the auth config, regenerate it with `npx auth@<better-auth version> generate --config src/server/auth.ts --output src/server/db/auth-schema.ts`, then `npm run db:generate`.
- `src/app/api/auth/[...all]/route.ts`: the Better Auth route handler. `src/lib/auth-client.ts`: the browser client. `src/lib/auth-errors.ts`: Better Auth error codes → `AuthErrors` message keys.
- `src/proxy.ts` (Next 16's renamed middleware): next-intl locale redirect, then a cookie-only redirect to `/{locale}/sign-in` for `/{locale}/dashboard`.
- Env: `BETTER_AUTH_SECRET` (required; `auth.ts` throws without it) and `BETTER_AUTH_URL` (the app's public URL). Test values are in `.env.test`.
- With `cacheComponents`, a component that reads `headers()` must render inside `<Suspense>`.

## i18n (UI language)

next-intl, locales `ro` (default) and `en`, always in the URL: every page lives under `src/app/[locale]/` (the root layout); `src/app/api/` stays outside it.

- `src/i18n/routing.ts` (locales, `isLocale`), `navigation.ts` (use its `Link`, `redirect`, `useRouter`, `usePathname` instead of `next/link` / `next/navigation`), `request.ts` (locale from `next/root-params`; keeps pages prerendered, so don't use `setRequestLocale` or read headers for the locale).
- All user-facing UI strings go in `messages/ro.json` and `messages/en.json` (same keys; `src/i18n/messages.test.ts` checks it). `ro.json` types the keys.
- Route handlers can't use root params: they get the locale with `localeFromCookieHeader` and translate with `apiTranslator` (`src/i18n/api-locale.ts`). The proxy keeps the `NEXT_LOCALE` cookie in sync with the URL on page loads.
- The UI language is separate from the language of generated descriptions (a per-shop setting).

## Generation and usage limits

- Descriptions stream through `streamObject` in `ai.ts` (effort `low`, `max_tokens` 4000) and `POST /api/products/[productId]/descriptions/stream` (server-sent events, `src/lib/generation-events.ts`); the JSON route `…/descriptions` is the non-streaming door.
- Every attempt is a `generation_attempts` row; `GENERATION_DAILY_LIMIT_PER_USER` / `GENERATION_DAILY_LIMIT_GLOBAL` (default 10 / 200, per day in Europe/Bucharest) count attempts of every status. Reservation is serialized by an advisory lock in `generation-quota.ts`.
- Anthropic spend limits come back as 400 (workspace/org limit) or 429 with `enforced_spend_limit_reached` (tier cap); `ai.ts` classifies them and they are never retried.
- Client side: `src/lib/generation-state.ts` (reducer: idle → streaming → retrying → done / error / cancelled) and `src/lib/generation-client.ts` (fetch + SSE parsing → actions), both unit-tested; `useDescriptionStream` only wires them to React. While streaming, the long description is shown as plain text (`htmlToPlainText`), never as HTML; `GenerationView` renders every state from props (see the styleguide).

## Environments

| | Database | Claude model |
| --- | --- | --- |
| Local dev | Postgres in Docker | Haiku while building, Sonnet to judge quality |
| Tests | Postgres in Docker | mocked |
| Production (Vercel) | Neon | `claude-haiku-5-5` for now (set via `ANTHROPIC_MODEL` in Vercel); switch to Sonnet only when pilot users or Phase 2 evals justify it |

Only `DATABASE_URL` differs between the local and production databases.

## Working conventions

- One branch per feature, small frequent commits.
- Romanian: generated descriptions (for now) and some tool names (e.g. `cauta_produse`, `genereaza_descriere`). User-facing UI text is Romanian and English, always through the message files. Code, comments, docs and identifiers are in English.

## Workflow (test-driven)

For every feature:
1. Plan first, including the list of test cases. Wait for approval before writing code.
2. Write the tests first and run them to confirm they fail.
3. Implement until the tests pass. Never change or delete a test to make it pass; if a test seems wrong, stop and ask.
4. Run typecheck, lint and tests before saying a task is done.

A task is done only when `npm run typecheck && npm run lint && npm test` all pass.

## What NOT to do

- Don't install dependencies that aren't in the approved plan; ask first.
- Don't put business logic in `src/app/` or call the Anthropic SDK outside `ai.ts`.
- Don't commit, push or merge unless asked.
- Don't edit files in `docs/` unless asked.
- Don't hardcode secrets or commit `.env.local`.
- Don't do work beyond the current task; mention follow-up ideas instead.
- Use npm only (no yarn, pnpm or bun).