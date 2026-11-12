# Task 3a: design foundation (plan)

## Context

The UI is a create-next-app prototype: Tailwind v4 with two color tokens, no component library, hardcoded light-only status colors, Arial overriding Geist (which lacks `latin-ext` for ă/ș/ț), and no app shell or navigation. The next screens (product list, product page with streamed generation, review, export) need a consistent base. This is a public demo and a portfolio piece, so it should look like a real product.

This task adds the base (tokens, themes, components, app shell, shared states, a dev styleguide) and moves the dashboard and CSV import onto it. **No new features, and behaviour stays the same.**

**Chosen direction:** A, "Focused workspace": zinc neutrals, Geist, compact density, sidebar. Two changes: a **terracotta** accent from B, and **native `<select>`** elements styled to match, not the Radix Select.

## Decisions

1. **shadcn/ui** (Radix primitives, code copied into `src/components/ui/`). It sits well on Tailwind v4, and we own the code. Init with the zinc base and CSS variables, then replace the token values with ours. If `shadcn init` can't detect Tailwind (we use the Turbopack loader, not PostCSS), write `components.json` by hand and run `shadcn add`. As a last resort, copy the component sources from the registry.
2. **Theme without a library** (no `next-themes`), following Next's own guide `02-guides/preventing-flash-before-hydration.md`:
   - The preference is stored in `localStorage["theme"]` as `light`, `dark` or `system` (default `system`).
   - A blocking inline `<script>` in `<head>` of the root layout sets `data-theme` and `color-scheme` on `<html>` before first paint. Pages stay statically prerendered because the server never reads a cookie.
   - `<html suppressHydrationWarning>` lets React keep the attribute the script set.
   - A `useLayoutEffect` in the provider re-applies the theme after React's dev Strict Mode remount, as the guide recommends.
   - Tailwind's dark variant is keyed to the attribute: `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *))`. Using an attribute avoids fighting React over `className`.
   - The provider listens for system changes (`matchMedia`) and other tabs (`storage` event).
3. **Native `<select>`** in a shadcn-styled `NativeSelect` wrapper (the registry's `native-select` if it exists, otherwise hand-written): chevron icon, token colors, focus ring. The two e2e tests that use `selectOption`/`toHaveValue` and the no-JS description-language form keep working unchanged.
4. **Toasts:** `sonner` (the shadcn toast), themed from our resolved theme.
5. **Icons:** `lucide-react`, always `aria-hidden` next to visible text.
6. **Route groups:** move the home, sign-in and sign-up pages into `src/app/[locale]/(public)/` with a layout that renders `SiteHeader`. Dashboard pages get their own shell layout. URLs don't change.
7. **Breakpoints:**
   - Below `lg` (1024px): hamburger + Sheet navigation. At `lg` and up: fixed sidebar (240px). 768px gets the mobile nav with full-width content.
   - Interactive controls are `h-11` (44px) below `md` and `h-9` (36px) from `md` up.
8. **e2e constraints, kept without touching any test:**
   - The shop name is rendered **once** (in the header), and the email only in the dashboard's Account card. The user-menu trigger shows initials; its content and the Sheet are unmounted when closed. This keeps `getByText(...)` strict-mode safe.
   - The dashboard keeps a visible **"Ieși din cont" button** (Account card) in addition to the user-menu item, because `auth.spec.ts` clicks a button with that name.
   - The language switcher stays as links ("English" link).
9. **Dev styleguide** at `/[locale]/dev/styleguide`: the page calls `notFound()` when `NODE_ENV === "production"`, so the production build serves a static 404. It is not linked anywhere and has `robots: noindex`.
   - It renders inside the real `AppShell` with a fake shop name, so the sidebar, header and mobile sheet can be checked too.
   - Its own section titles and sample data are hardcoded English. It is a dev tool, not user-facing UI. The components it shows use their real message keys.

## Dependencies to approve

Exact versions are pinned at install time:
- **`radix-ui`**: unified primitives, used by Dialog, DropdownMenu, Sheet and Label.
- **Helpers:** `class-variance-authority`, `clsx`, `tailwind-merge`.
- **Icons and toasts:** `lucide-react`, `sonner`.
- **Animations:** `tw-animate-css`, as a devDependency (CSS only).
- **CLI:** `shadcn` via `npx`, not installed.

Nothing else.

## Design tokens (`src/app/globals.css`)

- **Colors:** in `:root` (light) and `[data-theme=dark]`, exposed through `@theme inline` as `--color-*`. Components only use token classes (`bg-card`, `text-muted-foreground`, `border-border`, `bg-success-muted`…). No palette classes (`bg-green-100`) anywhere. A grep check is part of verification.

Final values (as implemented in `globals.css`, after the styleguide review; contrast checked with a script):

| Token | Light | Dark |
| --- | --- | --- |
| background / foreground | `#FFFFFF` / `#18181B` | `#09090B` / `#FAFAFA` |
| card, popover | `#FFFFFF` | `#18181B` |
| sidebar | `#FAFAFA` | `#111113` |
| muted / muted-foreground | `#F4F4F5` / `#52525B` | `#27272A` / `#A1A1AA` |
| accent (hover surface, shadcn meaning) | `#F4F4F5` | `#27272A` |
| border | `#E4E4E7` | `#27272A` |
| input (form-control borders, 3:1) | `#8E8E96` | `#71717A` |
| **primary** / primary-foreground | **`#B4532A`** / `#FFFFFF` | **`#E8956B`** / `#18181B` |
| primary hover | `#9A4422` | `#F0A882` |
| **ring** | `#B4532A` (5.0:1 on white) | `#E8956B` |
| success / success-muted (tint) | `#166534` / `#E8F0EB` | `#86EFAC` / `#25322C` |
| info / info-muted (tint) | `#1D4ED8` / `#E8EDFB` | `#93C5FD` / `#272D36` |
| warning / warning-muted (tint) | `#92400E` / `#F4ECE7` | `#FCD34D` / `#332E21` |
| destructive / destructive-muted (tint) | `#BE123C` / `#F9E7EC` | `#FB7185` / `#332328` |
| destructive-solid / solid-hover / foreground | `#BE123C` / `#9F1239` / `#FFFFFF` | `#BE123C` / `#E11D48` / `#FFFFFF` |
| overlay (dialog and sheet backdrop) | `rgb(9 9 11 / 0.6)` | `rgb(0 0 0 / 0.75)` + 2px blur |

**Status surfaces:** alerts and badges use the `*-muted` tint: the card color with 10% (dark 12%) of the status color, precomputed as hex. They have a colored border, icon and title; alert body text stays the foreground color. Status text on its tint is 5.3:1 or more in both themes. `src/app/globals.test.ts` fails if a theme-dependent token isn't redefined for dark.

**Primary vs destructive:** the destructive color is a cooler rose-crimson (about 345° hue, versus terracotta's about 18°), so the two don't read as the same color.
- Destructive text: `#BE123C` is 6.3:1 on white; `#FB7185` is 6.6:1 on the dark card.
- Destructive **buttons** use an outline style by default (`border-destructive text-destructive`, transparent). They fill with the deep `destructive-solid` red and white text only on hover or press (6.3:1; dark hover 4.7:1).
- A separate `destructive-solid` variant exists only for the confirm button inside destructive dialogs.
- The error badge uses the subtle style (destructive text on its tint, plus icon and label). The `ErrorState` is a neutral card with a destructive icon and title.
- The styleguide has a "Primary vs destructive" row: primary button, destructive (outline) button in its normal and hover states, destructive-solid, the error badge and the destructive alert, side by side.

- **Radius:** `--radius: 0.5rem`; sm/md/lg/xl derived from it, cards `rounded-xl` (0.75rem).
- **Spacing:** Tailwind's 4px `--spacing` scale, kept as the token.
- **Typography:**
  - `--font-sans`: Geist, `--font-mono`: Geist Mono, both loaded with `latin` + `latin-ext`. The `body { font-family: Arial }` rule is removed.
  - Sizes: `text-sm` in tables and forms, `text-base` for body text, page title `text-2xl font-semibold tracking-tight`, section title `text-lg font-semibold`.
- **Focus:** `focus-visible:ring-2 ring-ring ring-offset-2 ring-offset-background` on every interactive component.
- **Motion:** a global `prefers-reduced-motion: reduce` rule cuts animation and transition durations, and spinners use `motion-reduce:animate-none`.

## Components

**`src/components/ui/`** (shadcn, restyled through tokens only):
- `button` (variants: default, secondary, outline, ghost, destructive (outline style), destructive-solid, link; sizes: default, sm, icon; mobile `h-11`)
- `input` (including `file:` styles), `label`, `native-select`
- `table`, `badge` (adds the soft variants `success`, `info`, `warning`, `destructive`), `card`, `alert` (default, warning, destructive)
- `dialog`, `dropdown-menu`, `sheet`, `skeleton`, `separator`, `sonner`
- `src/lib/utils.ts` → `cn()`

**`src/components/states/`:**
- `empty-state.tsx`: icon, title, text, optional action.
- `error-state.tsx`: icon, title, message, a "Try again" button calling `onRetry`; `role="alert"`.
- `skeletons.tsx`: `PageHeaderSkeleton`, `CardSkeleton`, `TableSkeleton(rows, cols)`. The visible fallback text stays available to screen readers (`sr-only` "Loading…", the existing `Dashboard.loading` key).
- `spinner.tsx`: lucide `Loader2`, `animate-spin motion-reduce:animate-none`.

**`src/components/status-badge.tsx`:** `StatusBadge({ tone, icon, label })`, plus `IMPORT_STATUS_BADGE: Record<PreviewStatus, {tone, icon}>`:
- new → success + `CirclePlus`
- update → info + `RefreshCw`
- error → destructive + `CircleAlert`

The text label is always shown, so status is never color-only.

**`src/components/theme/`:**
- `theme-script.tsx`: renders `THEME_INIT_SCRIPT` in `<head>`, using the guide's `InlineScript` pattern (`type` text/javascript on the server, text/plain on the client) to avoid React's dev warning.
- `theme-provider.tsx` (client): context with `preference`, `resolvedTheme` and `setPreference`. `useSyncExternalStore` uses `"system"` as the server snapshot, so hydration never mismatches. It also handles the layout-effect re-apply and the `matchMedia`/`storage` listeners, and renders `<Toaster theme={resolvedTheme}>`.
- `theme-toggle.tsx`: an icon button (Sun/Moon/Monitor, `aria-label` "Theme: System") opening a `DropdownMenu` `RadioGroup` (Light, Dark, System). Fully keyboard operable through Radix.

**`src/lib/theme.ts` (pure, tested):**
- Constants: `THEME_PREFERENCES`, `THEME_STORAGE_KEY`.
- Preference handling: `parseThemePreference(unknown)` (invalid → `system`), `resolveTheme(pref, systemDark)`, `applyTheme(root, resolved)`.
- Storage: `readStoredPreference(storage)` and `writeStoredPreference(storage, pref)`, both wrapped in try/catch so blocked storage doesn't break the page.
- `THEME_INIT_SCRIPT`: built from the same constants, so the script and the provider can't drift apart.

**`src/components/app-shell/`:**
- `nav-items.ts`: `NAV_ITEMS` (Dashboard `/dashboard`, Products `/dashboard/products`, Import `/dashboard/import`, with lucide icons). `isNavItemActive(pathname, href)` matches `/dashboard` exactly and the others by prefix.
- `app-sidebar.tsx` (client): `<nav aria-label>` built from `NAV_ITEMS`. The active item gets `aria-current="page"`, a primary left bar and `font-medium`, so the cue isn't color alone.
- `mobile-nav.tsx` (client): a hamburger button (`aria-label` "Open menu") opening a left `Sheet` with the same nav and the language and theme toggles. It closes on navigation.
- `user-menu.tsx` (client): an initials avatar button opening a DropdownMenu with the name and email, then "Ieși din cont" (reuses the `SignOutButton` logic via a shared `useSignOut` hook).
- `app-header.tsx`: hamburger (below `lg`), shop name (truncated, rendered once), then `LocaleSwitcher` + `ThemeToggle` (hidden below `sm`, where they move into the Sheet), then `UserMenu`.
- `app-shell.tsx`: a skip link, sidebar, header and `<main id="content" className="min-w-0 …">`. `min-w-0` keeps wide tables from widening the page. Presentational: it takes `headerSlot`, so the styleguide can render it with fake data.
- `page-header.tsx`: title, description and an optional actions slot.

**Restyled:**
- `site-header.tsx`: public header with logo, `LocaleSwitcher` and `ThemeToggle`.
- `locale-switcher.tsx`: a segmented RO | EN control, still links.
- `auth-field.tsx`, the sign-in and sign-up forms, and the home page move onto `Input`, `Label`, `Button` and `Card`. Labels and button names stay the same.

## Routes

- `src/app/[locale]/layout.tsx`:
  - Geist loaded with `latin-ext`.
  - `suppressHydrationWarning` and `data-theme="light"` on `<html>`.
  - `<head>` holds `ThemeScript`; `ThemeProvider` wraps the children.
  - `SiteHeader` moves out of this file.
- `src/app/[locale]/(public)/layout.tsx` (new): `SiteHeader` + children. Move `page.tsx`, `sign-in/` and `sign-up/` here.
- `src/app/[locale]/dashboard/layout.tsx` (new): `AppShell` with the header's request-time part inside `<Suspense fallback={<Skeleton/>}>`. An `AppHeaderAccount` server component reads the session, calls `getShopForOwner` (`src/server/services/shops.ts`) and passes the shop name and user to `UserMenu`. With no session it redirects, like the pages do. Each page keeps its own session check, which is the real guard.
- `dashboard/page.tsx`: `PageHeader`, then a responsive card grid:
  - "Get started": Import CSV and Products link buttons.
  - "Shop settings": `DescriptionLanguageForm`, still a plain server-action form. A new client `SubmitButton` uses `useFormStatus` to show a spinner while pending and a success toast when the pending state ends. Errors still go to the error boundary.
  - "Account": the email and the `SignOutButton`.

  The Suspense fallback becomes `CardSkeleton`s.
- `dashboard/import/page.tsx`: `PageHeader`; the "Back to dashboard" link is removed, since the sidebar replaces it (its key is deleted). The fallback becomes `TableSkeleton`.
- `dashboard/products/page.tsx` (new placeholder): session check, `PageHeader`, then an `EmptyState` ("The product list is coming soon", with an "Import products" action).
- `dashboard/error.tsx` (new, client): `ErrorState` with `retry` (the Next 16.2+ prop).
- `dev/styleguide/page.tsx` (new). Sections:
  - token swatches with their names, typography
  - buttons (all variants, sizes, disabled and loading)
  - inputs: text, file, native select, and a hint and error example
  - all badges, including the import statuses and warning, and alerts
  - a card, and a wide sample preview table (to check horizontal scroll)
  - skeletons, empty state, error state
  - toast triggers (success and error), a dialog, a dropdown, the theme and language toggles

  All of it is wrapped in `AppShell`.

## CSV import (`src/components/import/csv-import.tsx`)

The state, handlers, debounce, ids, labels, roles and text all stay the same. Only the markup changes:
- **File:** `Label` + `Input type="file"` (same id, accept, onChange and hint) inside a dashed-border card.
- **Errors:** the top-level error and file errors become `Alert variant="destructive"`, keeping `role="alert"`.
- **Loading:** "Reading the file…" stays as text above a `TableSkeleton`, with `aria-live` kept.
- **Mapping:** the table becomes a responsive list of field rows (label left, `NativeSelect` right from `sm`; stacked on mobile). The ids `mapping-${column}` and the `<label htmlFor>` pairs are unchanged.
- **Preview:**
  - The counts render as three `StatusBadge`s with numbers; the same `t("counts")` string is kept as `sr-only` text.
  - Warnings become `Alert variant="warning"` with an icon, keeping `role="status"`.
  - The table uses the shadcn `Table` inside a focusable scroll region (`tabIndex=0`, `role="region"`, `aria-label`) with `min-w-[720px]`. SKU and handle are in mono. Row issues get an icon plus text in the destructive/warning token colors.
- **Confirm:** a primary `Button`, with a spinner while importing (same labels and disabled logic).
- **Result:** a `Card` with a check icon, title, the same result text and an "Import another file" button. A success toast is added (`resultTitle` + `result`). A failure on confirm also shows an error toast, while the inline alert stays.

## i18n

New keys go in `ro.json` + `en.json`. The existing parity test covers them.
- `Header`: `theme`, `themeCurrent` ("Theme: {theme}"), `themeLight`, `themeDark`, `themeSystem`
- `Nav`: `label`, `dashboard`, `products`, `import`, `openMenu`, `closeMenu`, `skipToContent`
- `UserMenu`: `label`, `signedInAs`
- `Dashboard`: `subtitle`, `getStartedTitle`, `importCardText`, `productsCardText`, `settingsTitle`, `accountTitle`, `saved`
- `Products`: `title`, `comingSoonTitle`, `comingSoonText`, `importAction`
- `States`: `errorTitle`, `errorText`, `retry`
- `CsvImport`: `previewTableLabel`, `importFailed`. `backToDashboard` is removed.

## Tests (TDD: write first, see them fail, then implement)

`src/lib/theme.test.ts`:
1. `parseThemePreference` returns `light`, `dark` and `system` as given; `null`, `""` and `"blue"` → `system`.
2. `resolveTheme`: light/dark ignore the system setting; system + dark system → dark; system + light system → light.
3. `readStoredPreference`: reads the stored value; a missing or invalid value → `system`; a storage that throws → `system`, without throwing.
4. `writeStoredPreference` stores the value; a storage that throws doesn't throw.
5. `applyTheme` sets `data-theme` and `style.colorScheme` on the given root.
6. `THEME_INIT_SCRIPT`, run with `new Function` against fake `document`/`localStorage`/`matchMedia`:
   - stored `dark` → `data-theme=dark`, regardless of the system setting
   - stored `system` + dark system → dark
   - nothing stored + light system → light
   - storage throws → follows the system setting, no exception

`src/components/app-shell/nav-items.test.ts`:
7. `/dashboard` is active only on `/dashboard`, not on `/dashboard/import`.
8. Import is active on `/dashboard/import`; Products on `/dashboard/products` and `/dashboard/products/123`.
9. Nothing is active on `/` or `/sign-in`; `/dashboard/importx` doesn't match Import (segment boundary).

Existing unit tests and all e2e specs stay unchanged and must pass. There are no component render tests and no snapshot tests (Vitest runs in Node without a DOM library, and adding one isn't in scope).

## Steps (branch `feat/design-foundation`)

I commit after each step, once typecheck, lint and tests pass for that step. Nothing is pushed until the end.

0. Save the plan to `docs/plans/`; add the decision note to `design-direction.md`.
1. Install the approved dependencies and run shadcn init and add. Write the tokens, fonts, dark variant and reduced-motion rule in `globals.css`.
2. Theme: tests 1–6 (failing), then `lib/theme.ts`, script, provider, toggle, and the root layout changes.
3. Shared pieces: ui components, states, `StatusBadge`, `PageHeader`.
4. Shell: tests 7–9 (failing), then `nav-items`, sidebar, mobile nav, user menu, header, the dashboard layout and the `(public)` route group. The existing dashboard and import pages keep working inside the shell with their old markup.
5. Styleguide page, including the "Primary vs destructive" row.
   **STOP here.** You review screenshots of the styleguide in both themes at 375, 768 and 1280px; I apply your feedback (committed) before going on.
6. Screens: dashboard, the products placeholder, `error.tsx`, CSV import, and the auth/home restyle. Then run the e2e suite.
7. Docs:
   - `architecture.md`: a decision-log row (shadcn, own theme script with localStorage, native selects, route groups) and the folder layout.
   - `CLAUDE.md`: a short UI section covering tokens only, `components/ui`, the styleguide and status badges.
   - `phase-1.md`: task 3a in the list.
8. Final full check (Verification below), then push the branch.

## Verification

- `npm run typecheck && npm run lint && npm test` all pass.
- Run `npm run test:e2e` locally (Docker DB up); all four specs pass **unchanged**.
- `npm run build`: the build succeeds with the pages still prerendered (the build output shows ○/◐, not ƒ, for the public pages). Then `npm start` and `curl -I localhost:3000/ro/dev/styleguide` returns 404.
- Grep for hardcoded colors in `src/` (`bg-(red|green|blue|amber|black|white)`, `#[0-9a-f]{3,6}` outside `globals.css`): there should be none.
- You check by hand, from screenshots (I won't use browser tools). At 375, 768 and 1280px, in both themes:
  - the styleguide, dashboard, import (with `scripts/data/seed-products.csv`), products placeholder, sign-in and home
  - no theme flash on hard reload with "dark" stored
  - keyboard: tab through the shell, menus and toggles, with a visible focus ring
  - no horizontal page scroll; the preview table scrolls inside its box

## Follow-ups (not in this task)
- A `cache()`d session helper so the layout and page don't each call `getSession`.
- Make the user menu the only place to sign out once `auth.spec.ts` is updated to open it (needs your OK to change the test).
- The product-list table switching to stacked cards on mobile (Task 3).
