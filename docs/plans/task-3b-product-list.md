# Task 3b: product list with description status (plan)

## Context

`/[locale]/dashboard/products` is a placeholder (`EmptyState` "coming soon"). After a CSV import the owner can't see their products or which ones still need a description. This task builds the real list: status per product (derived from `product_descriptions`), search, status filters with counts, sort, pagination, all in the URL, plus a minimal `/dashboard/products/[id]` placeholder that Task 4 replaces. No generation UI, no editing.

## Decisions

1. **Service** `src/server/services/products.ts` (new):
   - `listProducts({ shopId, q?, status, page, pageSize, sort })` → `{ rows, page, pageSize, total, counts: { all, none, draft, approved }, shopTotal }`.
     - `counts` respect the search `q` but not the status filter, so tabs show "how many of this search are in each status".
     - `total` = `counts[status]` (or `counts.all`): the number pagination works over.
     - `shopTotal` = all products of the shop, ignoring filters. It tells "no products at all" (import empty state) apart from "no results" (clear filters), and it's the number in the page header.
     - `page` is **clamped** to the last page (a stale link `?page=99` shows the last page, not an empty one); the effective page is returned. `pageSize` clamped to 1..100, default 25.
     - Row: `{ id, name, category, sku, price (string | null), imageUrl, status, updatedAt }`.
   - `getProduct({ shopId, productId })` → `{ id, name, sku, status } | null`. `null` for another shop's product or a missing one (callers can't tell which, same as `ProductNotFoundError` in `descriptions.ts`).
   - **Ownership:** every query is `where products.shop_id = shopId`; the door takes `shopId` from the session via `getShopForOwner` (never from the URL), same as `import/actions.ts`.
2. **Status derivation**: one SQL expression, no N+1:
   ```sql
   case
     when exists (select 1 from product_descriptions d where d.product_id = p.id and d.status = 'approved') then 'approved'
     when exists (select 1 from product_descriptions d where d.product_id = p.id) then 'draft'
     else 'none'
   end
   ```
   Both `exists` hit existing indexes (`product_descriptions_one_approved_per_product` partial unique on `product_id`; `product_descriptions_product_id_version_unique` has `product_id` as prefix). Products are already indexed by `shop_id` (prefix of `products_shop_id_handle_unique`). **No new indexes.**
   - "Last updated" = `greatest(p.updated_at, (select max(d.updated_at) from product_descriptions d where d.product_id = p.id))`, so generating or approving a description bumps the product, which is what the owner cares about.
   - Exactly **two queries**, run in parallel: (a) one aggregate `count(*) filter (where …)` query over a CTE of the shop's products with derived status → `shopTotal` + the four counts; (b) the page of rows (status filter, order, `limit`/`offset`). Clamping needs the count first, so (b) runs after (a) only when the requested page is past the end (rare); normally parallel with the requested offset.
3. **Search (diacritic-insensitive): `unaccent` extension. Needs a migration.**
   - Custom migration `drizzle/0006_unaccent.sql` (`npm run db:generate -- --custom --name=unaccent`): `CREATE EXTENSION IF NOT EXISTS unaccent;`. Available in the `pgvector/pgvector:pg17` image and on Neon. The test DB gets it through the global setup's migrations.
   - Condition: `unaccent(p.name) ilike unaccent(:pattern) or unaccent(coalesce(p.sku,'')) ilike unaccent(:pattern)`, pattern `%q%` with `%`, `_`, `\` escaped in `q`. Covers ă/â/î and both ș/ț (comma) and ş/ţ (cedilla), so "sapun", "săpun" and "SAPUN" all find "Săpun".
   - No index for it: the query is already scoped to one shop (≤ a few thousand rows), so a scan is milliseconds. If needed later: an immutable `unaccent` wrapper + `pg_trgm` GIN index (follow-up, not now).
   - Rejected: a normalized `search_text` column. Every write path (CSV import updates, future Shopify sync) would have to keep it in sync, and a generated column can't call `unaccent` (not immutable).
4. **Sort**: `updated` (newest first, default), `name` (A–Z), `price-asc`, `price-desc` (nulls last). Always `p.id` as tiebreaker so pages are stable. Name order uses the DB's default collation (Romanian ICU collation = follow-up).
5. **URL params** `src/lib/product-list-params.ts` (pure, Zod), each field falls back **independently** (`.catch()`), so one bad value doesn't reset the others:
   - `q`: trimmed, max 100 chars, empty → undefined. `status`: `all|none|draft|approved` (default `all`). `page`: int ≥ 1 (default 1). `sort` as above. Array values (`?q=a&q=b`) take the first.
   - `pageSize` is **not** in the URL (fixed 25; the service accepts it for the future API).
   - `productListHref(params, overrides)` builds the query object for links, omitting defaults (`/dashboard/products` stays clean), and resets `page` when `q`, `status` or `sort` change.
6. **Page structure** (Cache Components): the page passes the `searchParams` promise into a `<Suspense>` child that awaits it, reads the session, gets the shop, calls `listProducts`. The static shell (`PageHeader` title) prerenders.
   - Fallback: toolbar skeleton + `TableSkeleton` (desktop) / card skeletons (mobile).
   - Tabs and pagination are `Link`s (push: back button works). The search input uses `router.replace` after a 300 ms debounce (no history entry per keystroke). It sits in a `<form role="search" method="get">` with `q` (and hidden `status`/`sort`), so it works without JS. While the transition is pending, the results get `aria-busy` + reduced opacity.
7. **UI components** (tokens only, no new deps, no new shadcn components):
   - `src/components/products/description-status-badge.tsx`: `none` → neutral + `CircleDashedIcon`, `draft` → info + `PencilLineIcon`, `approved` → success + `CircleCheckIcon` (on `StatusBadge`).
   - `src/components/products/status-tabs.tsx`: a `nav` of links styled as a segmented control, `aria-current="page"` on the active one, label + count. Scrolls horizontally inside itself on 375px. Not ARIA tabs, since they navigate.
   - `src/components/products/product-search.tsx` (client): `Input` with a search icon, 44px below `md`.
   - `src/components/products/product-thumbnail.tsx` (client): `next/image` with `unoptimized` (external Shopify CDN URLs, no `remotePatterns` needed), 40×40, `object-cover`, lazy. Falls back to a `PackageIcon` tile on `null` or `onError`.
   - `src/components/products/product-table.tsx`: `Table` with columns thumbnail · name + category · SKU (`font-mono`) · price · status · updated.
     - Whole row clickable via a stretched link: the name is the only `Link`, `after:absolute after:inset-0`, row `relative`. One tab stop and one accessible name per row, focus ring on the row.
   - **Reusable mobile pattern** `src/components/list-card.tsx`: `ListCardList` (`ul`) + `ListCard` (`li` with stretched `Link`, slots `media`, `title`, `subtitle`, `meta`, `badge`). `ProductCards` uses it.
     - Table `hidden md:block`, cards `md:hidden`. Both are server-rendered (25 rows, cheap).
     - Note for Task 8: e2e should use `getByRole` (ignores `display:none`), not `getByText`.
   - `src/components/pagination.tsx` (generic): "1–25 of 200" (ICU message) + previous/next `Link`s. At the ends they render as disabled (`aria-disabled`, no href). Hidden when there's only one page except the range text.
   - Price: `useFormatter().number(Number(price), { style: "currency", currency: "RON" })`, `—` when null. The shop has no currency column. **RON is assumed** (follow-up: per-shop currency). Date: `format.dateTime(updatedAt, { dateStyle: "medium" })`.
   - Header: `PageHeader` title + description "200 products" (ICU plural, RO plural rules: 1 produs / 2 produse / 20 de produse) + "Import products" action button.
   - Empty states: `shopTotal === 0` → `EmptyState` (`PackageIcon`, import action). `total === 0` with filters → `EmptyState` (`SearchXIcon`, "Clear filters" link to `/dashboard/products`). Tabs and search stay visible in the second case.
8. **`/[locale]/dashboard/products/[id]/page.tsx`**: inside `Suspense` it awaits `params`, validates `id` with `z.uuid()` (invalid → `notFound()`), session → shop → `getProduct`. `null` → `notFound()`. Renders back link ("← Products"), `PageHeader` with name, SKU (mono), status badge, and a short "the product page is coming in the next task" note.
9. **i18n**: `Products` namespace rewritten in `messages/ro.json` + `en.json` (comingSoon* removed). Keys: count, tabs (all/none/draft/approved), status labels, search label/placeholder, sort label + options, table headers, range, previous/next, empty states, clear filters, product page back/placeholder. `ProductStatus` labels are shared by list and detail.
10. **Sort control**: a `NativeSelect` next to the search, in a small client component that navigates on change. A `noscript`-friendly submit isn't needed: it's in the same GET form.

11. **Sample descriptions for the seed shop** (dev only, no Claude calls): `npm run db:seed:descriptions`.
   - Logic in `src/server/dev/sample-descriptions.ts`: `seedSampleDescriptions(shopId)` → `{ draft, approved, skipped }`. It's demo data, not product logic, so it's outside `services/`; it lives under `src/` so the DB test can import it.
   - Deterministic split over the shop's products ordered by `handle`: index `i % 3 === 0` → draft (every second one of these gets 2 draft versions), `1` → approved (v1 draft + v2 approved, `approvedAt` set), `2` → none.
   - Canned Romanian content built from the product name (title ≤70, short, long HTML using only the allowed tags, 3 bullets, meta ≤160), `language` = shop's description language, `model: "sample"`, tokens 0.
   - **Idempotent:** only products with no description rows at all get samples, so a rerun inserts nothing and real generated descriptions are never touched.
   - Script `scripts/seed-descriptions.ts`: same local-only `DATABASE_URL` guard and same seed-shop resolution as `db:seed` (`SEED_OWNER_EMAIL`'s shop, else "Magazin Demo"). Both are extracted into a shared `scripts/seed-shop.ts` used by both scripts; it never creates a shop for descriptions (no shop/no products → message, exit 1).
   - CLAUDE.md commands section gets the new script.

## Tests (written first, run red)

**Unit: `src/lib/product-list-params.test.ts`**
- empty params → defaults (`status: all`, `page: 1`, `sort: updated`, `q` undefined)
- valid values pass through
- invalid status / sort → default, others kept
- page: `0`, `-1`, `abc`, `1.5`, `""` → 1; `"3"` → 3
- `q`: trimmed; whitespace-only → undefined; >100 chars truncated (or rejected → undefined; decide: **truncate**)
- array values take the first
- `productListHref`: omits defaults; changing status/q/sort resets page; keeps others

**DB: `src/server/services/products.db.test.ts`**
- status: product without descriptions → `none`; with 2 drafts → `draft`; with draft + approved → `approved`
- counts: correct for a mix; `shopTotal` ignores `q`; counts respect `q`
- search: by name substring, case-insensitive; by SKU; `"sapun"` finds `"Săpun"`; `"sapun"` finds the cedilla spelling `"Săpun cu ş"` row too; `%` and `_` in `q` are literal
- filter: each of `none`, `draft`, `approved` returns only those rows, `total` matches
- pagination: 30 products, pageSize 25 → page 1 has 25, page 2 has 5, no overlap; page 99 → clamped to 2
- sort: `name`, `price-asc` (nulls last), `updated` (description newer than product bumps it)
- ownership: shop A's list never contains shop B's products, and B's descriptions don't change A's statuses/counts
- `getProduct`: returns own product with status; returns `null` for shop B's product (the `[id]` page's `notFound`) and for a random uuid

**DB: `src/server/dev/sample-descriptions.db.test.ts`**
- 9 products → 3 none / 3 draft / 3 approved via `listProducts` counts; some drafts have 2 versions; approved ones have exactly one approved row
- running it twice inserts nothing the second time (same row count, same statuses)
- a product that already has a description is skipped
- another shop's products are untouched

(The page's `notFound()` call itself is a one-line branch on `getProduct`'s `null`; it isn't unit-tested beyond the service, consistent with how pages are tested today. Covered by e2e in Task 8.)

## Files

New:
- `drizzle/0006_unaccent.sql` (+ journal/snapshot from drizzle-kit)
- `src/server/services/products.ts`, `products.db.test.ts`
- `src/lib/product-list-params.ts`, `.test.ts`
- `src/components/list-card.tsx`, `src/components/pagination.tsx`
- `src/components/products/{description-status-badge,status-tabs,product-toolbar,product-list-transition,product-thumbnail,product-table,product-cards,product-list-skeleton}.tsx`, `use-product-format.ts` (search and sort ended up in one `product-toolbar`; `product-list-transition` shares the pending state with the results)
- `src/server/dev/sample-descriptions.ts`, `.db.test.ts`; `scripts/seed-descriptions.ts`, `scripts/seed-shop.ts`; `src/server/db/test/fixtures.ts` (shared DB test row builders)
- `src/app/[locale]/dashboard/products/[id]/page.tsx`

Changed:
- `src/app/[locale]/dashboard/products/page.tsx` (replace placeholder)
- `messages/ro.json`, `messages/en.json`
- `src/app/[locale]/dev/styleguide/page.tsx` / `styleguide-demos.tsx`: status badges, `ListCard`, pagination, status tabs, product table with sample rows (all three statuses, missing image, null price)
- `CLAUDE.md`: screenshots example → `npm run screenshots -- /ro/dashboard/products "/ro/dashboard/products?status=none&q=sapun"`; mention `unaccent` in the DB notes
- `docs/architecture.md`: decision-log row for `unaccent` search; `docs/phase-1.md`: tick 3, add the RON assumption
- `docs/plans/task-3b-product-list.md`: this plan

Reused: `PageHeader`, `EmptyState`, `LoadingState` + `TableSkeleton`, `StatusBadge`, `Table`, `Input`, `NativeSelect`, `Button`, `focusRing` (`src/lib/utils.ts`), `Link`/`useRouter`/`usePathname` (`src/i18n/navigation.ts`), `getShopForOwner` (`src/server/services/shops.ts`), session pattern from `dashboard/page.tsx`.

## Steps

0. Copy plan to `docs/plans/task-3b-product-list.md`.
1. Unit tests for params → red → implement `product-list-params.ts` → green.
2. Migration `0006_unaccent`; DB tests → red → `products.ts` → green (`npm run test:db`).
3. Messages (RO + EN).
4. Components + styleguide entries.
5. Products page + `[id]` page.
6. Docs updates (CLAUDE.md, architecture, phase-1).
7. `npm run typecheck && npm run lint && npm test && npm run test:db`; `npm run build`.

## Verification

- All four commands above green; `npm run build` passes (CSS token check).
- Grep: no palette classes or hex values in the new components.
- `npm run db:migrate` locally, `npm run db:seed`, then you review with `npm run screenshots:login` + `SCREENSHOT_STORAGE_STATE=.auth/session.json npm run screenshots -- /ro/dashboard/products "/ro/dashboard/products?q=sapun" "/ro/dashboard/products?q=zzz" /en/dashboard/products` (375/768/1280, light + dark). I won't use a browser.
- `npm run db:seed && npm run db:seed:descriptions` gives the real list all three statuses (~67/67/66); the styleguide also shows them with sample rows.
- Production: the migration runs `CREATE EXTENSION unaccent` on Neon (supported; the owner role can create it).

## Follow-ups (not in this task)

- Trigram index for search if a shop gets large; Romanian ICU collation for name sort.
- Per-shop currency.
