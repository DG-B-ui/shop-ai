# shop-ai

SEO-friendly product descriptions in Romanian for small online shops, generated
by Claude and reviewed by the shop owner before they are used.

- **Live app:** https://shop-ai-seven-vert.vercel.app/ (sign-up is invite-only)
- **Demo shop, no account needed:** https://shop-ai-seven-vert.vercel.app/en/demo

## What it does

Many small Romanian shops list products with a name, a price and little else.
shop-ai imports a Shopify-compatible CSV (a Shopify product export or a generic
product CSV) and generates, for each product, a title, a short and a long
description, bullet points and a meta description, using only the facts in the
product data. Descriptions are in Romanian by default; English is a per-shop
setting.

The owner watches the text stream in, edits it in a rich-text editor, approves
one version, and exports the approved descriptions as a Shopify-compatible CSV,
built to Shopify's documented import format (not yet tested against a live
store), for products that came from a Shopify export. The interface
is in Romanian and English.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/landing/products-en-dark-desktop.webp">
    <img src="public/landing/products-en-light-desktop.webp" alt="Product list of the demo shop, with a description status for each product">
  </picture>
</p>
<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/landing/product-en-dark-desktop.webp">
    <img src="public/landing/product-en-light-desktop.webp" alt="A product page with its generated description">
  </picture>
</p>
<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/landing/export-en-dark-desktop.webp">
    <img src="public/landing/export-en-light-desktop.webp" alt="Export of the approved descriptions as a CSV file">
  </picture>
</p>

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript ·
Tailwind CSS 4 + shadcn/ui · Postgres with Drizzle ORM (Neon in production,
Docker locally) · Better Auth · next-intl · Anthropic TypeScript SDK
(Claude Haiku 5.5) · Tiptap · Zod · Vitest · Playwright · Vercel

## Technical choices

- **Streaming with structured output.** Every Claude call goes through one
  wrapper (`src/server/services/ai.ts`). Descriptions are requested as
  structured JSON and streamed; a small tolerant parser turns the growing JSON
  into partial objects, the browser receives field-level updates as
  server-sent events, and the finished object is validated with Zod. Invalid
  output gets exactly one retry.
- **Immutable versions.** Every generation and every saved edit is a new row;
  only approval changes. A partial unique index allows at most one approved
  version per product, so the history and what was approved are never lost.
- **Invite-only, with quotas and spend-limit handling.** Sign-up needs an
  invite code. Every generation attempt (successful, failed or cancelled) is
  recorded and counts toward daily limits per user and for the whole app,
  reserved under a Postgres advisory lock so concurrent requests can't exceed
  them. Anthropic spend-limit errors (workspace limit or tier cap) are
  recognized and never retried.
- **A fake Anthropic server for e2e tests.** Playwright starts a local server
  that speaks the Messages streaming API (`tests/e2e/fake-anthropic/`) and
  points the app at it with `ANTHROPIC_BASE_URL`, so the e2e tests go through
  the real streaming path without an API key and can't make a real call.
- **Measured, not guessed** ([`docs/measurements/`](docs/measurements/)):
  - Acceptance run, 50 products, Claude Haiku 5.5: 50 of 50 succeeded; median
    cost $0.00046 per product ($0.026 for all 50); time to first streamed text
    1.3 s median, 6.4 s p95; total 3.2 s median, 7.8 s p95.
  - Prompt v1 → v2 (3 products × 2 runs): the "category in the title" check
    went from 6 of 6 outputs flagged to 0 of 6, and "price or SKU in the text"
    from 4 of 6 to 0 of 6. On 3 held-out products: from 2 and 3 of 6 to 0 of 6.
  - Photo input at the shipped size (512 px), 2 runs on each of 4 test photos:
    the photo added visible details missing from the data (the colors of the
    sneaker and the flask in every run) and cost about 20% more per generation
    ($0.00061 vs $0.00050), but 3 of 8 runs invented something from the photo,
    against 0 of 8 text-only. So "Use photo" ships off by default.
- **Thin doors, one service layer.** Pages, server actions and route handlers
  only validate input and call `src/server/services/`, so the planned REST API
  and MCP server can reuse the same logic.

## How it was built with Claude Code

- **CLAUDE.md** holds the stack, commands, architecture rules and a "what not
  to do" list; [`docs/architecture.md`](docs/architecture.md) keeps a decision
  log with the reasoning behind each choice.
- **Plan mode first:** every feature started as a plan, including its list of
  test cases, approved before any code was written (some are kept in
  [`docs/plans/`](docs/plans/)).
- **Tests first:** tests were written and seen failing before the
  implementation: unit tests (Vitest), database integration tests against a
  real Postgres, and Playwright end-to-end tests.
- **Playwright MCP** (`.mcp.json`) let Claude open the running app and check
  pages in both themes and at mobile and desktop widths.

## Run it locally

Requirements: Node.js 22 and Docker.

```bash
npm install
cp .env.example .env.local   # set ANTHROPIC_API_KEY and BETTER_AUTH_SECRET (the file says how to generate it)
docker compose up -d         # Postgres with the shop_ai and shop_ai_test databases
npm run db:migrate
npm run invite:create -- --note "local"   # prints an invite code for sign-up
npm run dev                  # http://localhost:3000
```

Optional: `npm run db:seed:demo` loads the public demo shop (`/en/demo`), and
`npm run db:seed` loads about 200 sample products (set `SEED_OWNER_EMAIL` in
`.env.local` to your account's email first so they appear in your shop). The full list of commands
is in [`CLAUDE.md`](CLAUDE.md).

## Tests

```bash
npm run typecheck && npm run lint && npm test   # unit tests; no API key needed
npm run test:db                                 # database integration tests (needs Docker)
npx playwright install chromium                 # once
npm run test:e2e                                # end-to-end, against the fake Anthropic server
```

The e2e tests start their own dev server on port 3100, so stop any `npm run dev`
in the project first (Next.js runs one dev server per project folder). CI runs
typecheck, lint, unit tests, migrations and database tests on every push. Tests
never call the real Claude API; only the manual measurement scripts do.

## Credits

Demo and test photos come from Wikimedia Commons, CC0 or public domain; sources
and licenses are listed in `scripts/data/demo-shop/products.json` and
[`docs/measurements/vision.md`](docs/measurements/vision.md).

---

© Dan George. All rights reserved.
Built by [Dan George](https://www.linkedin.com/in/dan-george-burghelea-0ba61b141/).
