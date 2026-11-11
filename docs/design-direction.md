# Design direction (Phase 1, Task 3a)

> **Decision (2026-11-11):** Direction A, with two changes.
> - **Terracotta accent:** A's indigo is replaced by B's terracotta (primary and ring `#B4532A` light / `#E8956B` dark), swappable through tokens only.
> - **Native `<select>`** elements, styled to match, instead of the Radix Select.
>
> To keep the accent and errors apart, destructive is a cooler rose-crimson (`#BE123C` / dark `#FB7185`), destructive buttons use an outline style and fill with a deep red only on hover or in confirm dialogs. Final token values: see the plan.
>
> See [plans/task-3a-design-foundation.md](plans/task-3a-design-foundation.md) for the implementation plan.

## What we have today

- **Tailwind CSS v4**, wired through the `@tailwindcss/turbopack` loader (no PostCSS config, no `tailwind.config`). Tokens would live in `src/app/globals.css` under `@theme inline`.
- **No component library**: no shadcn/ui, Radix, `clsx`/`tailwind-merge`/`cva`, or icon set. Every screen uses ad-hoc utility classes.
- **Global styles** are the create-next-app defaults: only `--background` and `--foreground`, dark mode only through `prefers-color-scheme`, and `body { font-family: Arial }`, which overrides the Geist font loaded in the layout.
- **Fonts**: Geist and Geist Mono are loaded with `subsets: ["latin"]` only. Romanian ă, â, î, ș, ț need `latin-ext`, so today they probably fall back to another font.
- **Colors are hardcoded** in components: the status badges (`bg-green-100 text-green-800`…), the amber warning and `text-red-600` errors only work in light mode.
- **Layout**: one `SiteHeader` (home link + RO/EN switcher) for every page. Dashboard and import are plain centred columns with no app shell or navigation between them.
- **Constraints the redesign must keep**: e2e tests use native `<select>` elements (`selectOption`, `toHaveValue`), and the description-language form works without JavaScript. Vitest runs `*.test.ts` in a Node environment, with no DOM testing library.

Both directions below fix the font issues, use shadcn/ui-style semantic tokens (`--background`, `--card`, `--primary`, `--muted-foreground`, `--border`, `--ring`, plus `--success`, `--info`, `--warning` and `--destructive`, each with a matching `-foreground`), and always show status as an icon plus a text label, never color alone. All text/background pairs listed reach WCAG AA (4.5:1 for body text) or better.

## Direction A: Focused workspace (recommended)

**Feel:** a calm, professional SaaS tool in the style of Linear or Vercel. Neutral and precise, with one accent color. The product's content (product names, generated text) is the most colorful thing on screen. It looks like something a shop owner can trust with their catalogue.

**Typography:** Geist Sans (latin + latin-ext) for everything. Geist Mono for SKUs, handles and numbers in tables. 14px base in dense areas (tables, forms), 16px for body text. Headings weight 600 with tight tracking: page title 24px, section title 18px.

**Density:** compact. Table rows about 40px, inputs and buttons 36px on desktop, 44px touch targets on mobile. 4px spacing scale.

**Shape:** radius 0.5rem (cards 0.75rem). 1px borders, almost no shadows (only on popovers and dialogs).

**Layout:** collapsible left sidebar (Dashboard, Products, Import) on desktop; on mobile a top bar with a hamburger that opens the nav in a sheet.

| Token | Light | Dark |
| --- | --- | --- |
| background | `#FFFFFF` | `#09090B` |
| card / sidebar | `#FFFFFF` / `#FAFAFA` | `#18181B` / `#111113` |
| muted (surfaces) | `#F4F4F5` | `#27272A` |
| border / input | `#E4E4E7` | `#27272A` |
| foreground | `#18181B` | `#FAFAFA` |
| muted-foreground | `#52525B` | `#A1A1AA` |
| primary (indigo) | `#4F46E5`, text `#FFFFFF` | `#818CF8`, text `#1E1B4B` |
| ring (focus) | `#6366F1` | `#A5B4FC` |
| success (New) | `#15803D` on `#F0FDF4` | `#86EFAC` on `#052E16` |
| info (Update) | `#1D4ED8` on `#EFF6FF` | `#93C5FD` on `#172554` |
| warning | `#92400E` on `#FFFBEB` | `#FCD34D` on `#451A03` |
| destructive (Error) | `#B91C1C` on `#FEF2F2` | `#FCA5A5` on `#450A0A` |

## Direction B: Warm studio

**Feel:** friendly and editorial, like a writing tool rather than an admin panel. Warm off-white paper tones and a terracotta accent point to "copywriting" and feel approachable to non-technical owners. It is more distinctive in a portfolio, but less neutral next to product photos and dense tables.

**Typography:** Figtree (latin-ext) for the UI, 15px base. Fraunces (a serif, latin-ext) only for page titles and empty-state headings. Geist Mono for SKUs and handles.

**Density:** comfortable. Table rows about 48px, inputs and buttons 40px (44px on mobile). More whitespace between sections.

**Shape:** radius 0.75rem (cards 1rem). Soft shadows on cards.

**Layout:** top navigation bar (logo, Dashboard / Products / Import, then the toggles and the user menu). On mobile the links collapse into a sheet behind a hamburger.

| Token | Light | Dark |
| --- | --- | --- |
| background | `#FAF9F7` | `#1C1917` |
| card | `#FFFFFF` | `#292524` |
| muted (surfaces) | `#F5F5F4` | `#3A3532` |
| border / input | `#E7E5E4` | `#44403C` |
| foreground | `#1C1917` | `#F5F5F4` |
| muted-foreground | `#57534E` | `#A8A29E` |
| primary (terracotta) | `#B4532A`, text `#FFFFFF` | `#E8956B`, text `#1C1917` |
| ring (focus) | `#C2410C` | `#FDBA74` |
| success (New) | `#166534` on `#F0FDF4` | `#86EFAC` on `#14281C` |
| info (Update) | `#1E40AF` on `#EFF6FF` | `#93C5FD` on `#1E2A44` |
| warning | `#92400E` on `#FEF3C7` | `#FCD34D` on `#3B2410` |
| destructive (Error) | `#991B1B` on `#FEF2F2` | `#FCA5A5` on `#3F1414` |

## Recommendation: A

- The next screens are data-heavy: a product list of about 200 items, the import preview, and a review screen with the original and the generated text side by side. Compact density and one neutral font make those easier to scan, and Geist is already in the project.
- A sidebar has room for later sections (Chatbot, Reviews, Settings, API keys) without crowding the header. A top bar runs out of space by Phase 3.
- A neutral interface keeps attention on the shop's products and the generated text, which is what the demo is meant to show.
- Lower risk: one font family and fewer shadows mean fewer ways for the two themes to drift apart.

If you like A's structure but B's warmth, B's terracotta accent and warm neutrals can be swapped into A's layout and density. Only the token values change.
