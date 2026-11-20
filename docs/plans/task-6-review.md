# Task 6: review — edit, approve, regenerate, history (plan)

## Context
Completes the core flow import → generate → **approve** (→ export in Task 7). Today a product can only accumulate generated drafts; nothing in the app approves, edits or shows older versions (only `db:seed:descriptions` writes approved rows). After this task a shop owner can edit a description into a new immutable version, approve/unapprove any version, and browse history. Task order changes to 6 → 6b → 7 → 5.

## What exists today (checked)
- `product_descriptions` already has `approved_at` (0003) and the partial unique index `product_descriptions_one_approved_per_product` (`WHERE status = 'approved'`), with a DB test in `schema.db.test.ts:131`. So the invariant exists; 0008 doesn't need `approved_at`.
- `descriptionOutputSchema` (`src/lib/description-output.ts`) is **also the schema sent to Claude** as structured output, so edit-only constraints must go in a separate schema that extends it. Otherwise generation changes.
- Sanitizing plus the "no text left" check are inline in `descriptions.ts` `save()` (lines 218–221).
- `getProduct` sanitizes the latest version on read. `statusSql` in `products.ts` derives none/draft/approved with two `EXISTS`.
- `DescriptionDto` (`src/lib/generation-events.ts`) is shared with the SSE `done` event and has `model: string`.
- With `cacheComponents`, Next keeps up to 3 routes alive in `<Activity>` (`02-guides/preserving-ui-state.md`). An in-app navigation hides the editor rather than destroying it, but the 4th navigation evicts it. Next's `Link` has `onNavigate` (cancellable), but the sidebar/user-menu links aren't ours.

## Where I'd change the decisions
1. **0008 is smaller than described**: no `approved_at` (exists). Instead it adds `source`, `parent_id`, and two guarantees (below).
2. **"parent_id FK, same product"**: a plain FK can't enforce *same product*. I'd use a composite FK `(parent_id, product_id) → (id, product_id)`, which needs `UNIQUE (id, product_id)`. With a NULL `parent_id` the FK is skipped (MATCH SIMPLE), so the rule lives in the DB rather than only in the service.
3. **Model and tokens for edited versions**: an edit has no model or token usage. Copying the parent's model mislabels it, and 0 tokens is a fake number. I'd drop NOT NULL on `model`, `input_tokens` and `output_tokens`, and add `CHECK (source <> 'generated' OR (model, input_tokens, output_tokens all NOT NULL))`. I'd also add `CHECK ((source = 'edited') = (parent_id IS NOT NULL))`. `DescriptionDto.model` becomes `string | null`, and history shows "Edited from v2" instead of a model.
4. **Keep `DEFAULT 'generated'` on `source`**, unlike `language` in 0004 where the default was dropped. The default is what makes the migration safe to apply on Neon while the old code is still deployed. It can be dropped in a later migration.
5. **Server-only safety caps on edits**: generated output is bounded by `max_tokens`, but user input isn't. The edit schema adds `longDescription ≤ 20,000` chars of HTML and each bullet `≤ 300`. These are not shown as counters, because no real description gets near them, but the server rejects anything past them. Everything visible stays identical to generation (decision 2 holds).
6. **Regenerate while editing → disabled with a hint** ("Save or discard your edits first"), not "discard and generate". One click shouldn't both throw away work and spend quota. Symmetrically, Edit/Approve are disabled while a generation streams.
7. **Unchanged save is rejected** (`unchanged`): Save is disabled when nothing is dirty, and the server also compares the normalized values against the parent. This prevents duplicate versions.
8. **JSON routes → Later.** `/api/v1` with per-shop keys doesn't exist yet. More session-only JSON routes would have no consumer, and the services are the reusable part.

## Migration 0008 (`drizzle/0008_description_review.sql`)
Generated with `npm run db:generate` from `schema.ts`, then hand-edited only to add the backfill line (same pattern as 0004, explained in a comment):
```sql
CREATE TYPE description_source AS ENUM('generated','edited','sample');
ALTER TABLE product_descriptions ADD COLUMN source description_source DEFAULT 'generated' NOT NULL;
UPDATE product_descriptions SET source = 'sample' WHERE model = 'sample';   -- hand-added
ALTER TABLE product_descriptions ADD COLUMN parent_id uuid;
ALTER TABLE product_descriptions ALTER COLUMN model DROP NOT NULL;           -- + input_tokens, output_tokens
ALTER TABLE product_descriptions ADD CONSTRAINT product_descriptions_id_product_id_unique UNIQUE (id, product_id);
ALTER TABLE product_descriptions ADD CONSTRAINT product_descriptions_parent_fk
  FOREIGN KEY (parent_id, product_id) REFERENCES product_descriptions(id, product_id);  -- NO ACTION; versions are only deleted with their product
ALTER TABLE product_descriptions ADD CONSTRAINT product_descriptions_parent_iff_edited CHECK ((source = 'edited') = (parent_id IS NOT NULL));
ALTER TABLE product_descriptions ADD CONSTRAINT product_descriptions_generated_has_usage CHECK (source <> 'generated' OR (model IS NOT NULL AND input_tokens IS NOT NULL AND output_tokens IS NOT NULL));
```
**Neon before merge: yes, it's additive.**
- The new columns are a constant-default NOT NULL (metadata-only on PG 11+) and a nullable column.
- Dropping NOT NULL relaxes the table.
- The CHECKs hold for every existing row and for every insert the old code makes (source defaults to generated, which comes with a model and tokens).
- The unique index and FK build on a small table.

Old code keeps working unchanged. The one caveat is rolling back the app *after* edited rows exist: the old UI would render a null model. Apply with `DATABASE_URL=<neon> npm run db:migrate`.

`sample-descriptions.ts` sets `source: 'sample'` explicitly from now on.

## Long-description editor: Tiptap v3, lazy-loaded
- **Packages** (exact pins; check peer deps with `npm view` before installing): `@tiptap/react`, `@tiptap/pm`, `@tiptap/core`, plus only these extensions: Document, Paragraph, Text, Heading (`levels: [2, 3]`), Bold, Italic, BulletList + ListItem (`@tiptap/extension-list`), UndoRedo (`@tiptap/extensions`). No StarterKit, so no code, links, blockquote, images or ordered lists. The schema itself can't produce a tag outside our list, and pasted HTML is parsed into the schema, so foreign tags disappear on paste.
- **Bundle cost**: about 90–110 KB gzipped, mostly ProseMirror. That's an estimate; I'll measure the actual chunk in `next build` and put the number in the decision log. Loaded with `next/dynamic` (`ssr: false`) only when Edit is clicked, so the product page's initial JS doesn't grow. Tiptap v3 supports React 19, and `useEditor({ immediatelyRender: false })` avoids hydration mismatches.
- **Rejected**:
  - **Lexical** (~50 KB gz): smaller, but its HTML export emits `dir`/`style`/`span` noise. Restricting nodes is more custom code.
  - **`contentEditable` + `execCommand`**: deprecated and inconsistent across browsers.
  - **Markdown textarea**: wrong for non-technical shop owners.
- **HTML shape**: Tiptap writes `<li><p>x</p></li>`. A pure `normalizeEditorHtml` unwraps a single `<p>` inside `<li>` so edited HTML matches generated HTML (unit-tested). The server still runs `sanitizeDescriptionHtml` and treats it as authoritative.
- **Toolbar**: H2, H3, Bold, Italic, Bullet list, Undo, Redo. Buttons use `aria-pressed` and translated labels, are 44px below `md`, and the editor is labelled by its field label.
- **Constraint**: client code must not import `src/lib/description-html.ts`, because it pulls in `sanitize-html`.

## Services (`src/server/services/description-review.ts`, split from `descriptions.ts`, which stays generation-only)
- `listVersions({ shopId, productId })` returns `VersionSummary[]`, newest first: `{ id, version, source, status, model, createdAt, approvedAt, parentVersion }`. One query with a self-join for `parentVersion`. Throws `ProductNotFoundError`.
- `getVersion({ shopId, productId, version })` returns `DescriptionDto | null`, sanitized on read like `getProduct`.
- `saveEditedVersion({ shopId, productId, parentId, values })` returns `DescriptionDto`. In order:
  1. Validates with `editedDescriptionSchema` (the output schema plus the caps).
  2. Checks that the parent belongs to the product and the shop.
  3. Sanitizes and runs the text check through a shared `prepareLongDescription()` that `descriptions.ts` `save()` also uses.
  4. Rejects `unchanged`.
  5. Inserts the next version as draft: `source='edited'`, parent, the parent's `language`, null model and tokens.

  It retries once on a version-number unique race. Errors: `DescriptionValidationError { issues: FieldIssues }`, `UnchangedEditError`, `ProductNotFoundError`.
- `approveVersion({ shopId, productId, descriptionId })`: in one transaction, `SELECT … FROM products WHERE id AND shop_id FOR UPDATE` checks ownership and serializes approvals per product. It then demotes the current approved row (status draft, `approved_at` null) and approves the target (`approved_at = now()`). Idempotent. Returns `{ approved, replacedVersion }`.
- `unapproveVersion({ shopId, productId })`: same lock. Approved → draft. No-op if nothing is approved.
- `toDescriptionDto` gains `source` and `parentVersion` (or `parentId`); `model` becomes nullable. `descriptionDtoSchema` changes to match. **Existing test fixtures that build a `DescriptionDto` get the new fields added.** That's a schema change, not a weakened test, but I'm calling it out because of the "never change a test" rule.

## List / page: "new draft" badge, no N+1
- `products.ts`: add `hasNewDraft` (boolean) to `ProductListRow` and `ProductDetail`, as one more correlated subquery in the existing CTE: `exists(approved a where a.product_id = p.id and exists(d where d.product_id = p.id and d.version > a.version))`. It reuses the existing indexes. Status values, filters and counts don't change.
- `NewDraftBadge` (`StatusBadge`, tone `info`, icon plus label "Draft nou" / "New draft") sits next to the approved badge in `product-table.tsx`, `product-cards.tsx`, and the page header.

## UI layout (product page)
```
xl:  [ Product info  ]  [ Description card (row-span 2)           ]
     [ Versions      ]  [                                          ]
<xl: Product info → Description card → Versions   (DOM order)
```
- **Description card, viewing the latest version** (the default):
  - Meta line: "v3 · Generated · 20 Nov 14:02 · claude-haiku-5-5" + status badge (+ new-draft badge).
  - Actions: **Approve** (primary) or **Unapprove** (outline), **Edit** (outline), **Regenerate** (outline, with the remaining count; Generate stays primary when there's no version yet).
  - The existing streaming states are unchanged.
- **Viewing an older version** (`?v=2`, linkable, works with back/forward, keeps the list params):
  - Info banner: "Version 2 — read only" with a **Back to latest** link.
  - Actions: Approve/Unapprove, **Edit from this version**. Generation controls are hidden.
  - An invalid or unknown `v` silently shows the latest version.
- **Editing** (client state):
  - Title input, short description textarea and meta textarea, each with the existing `CharCount`.
  - Tiptap for the long description.
  - The bullets editor: inputs with add, remove, move up/down; add is disabled at 6 and remove at 3. Plus `BulletsCount`.
  - **Save** (primary, disabled when clean or invalid) and **Discard** (outline; confirms if dirty).
  - Field errors are inline and localized. Over-limit blocks Save with "Title is 4 characters over the limit".
  - Generate, Approve and the history links behave as described above.
  - After saving: a toast "Version 4 saved", `refresh()`, and back to viewing the latest version.
- **Versions card**: a list of rows (`v3 · Edited from v2 · date · model`), with the approved badge on the approved one and the current row marked `aria-current`. Each row links to `?v=n`. All versions are shown, since 10/day keeps the list short; capping it goes under Later.
- **Unsaved-changes guard** (`useUnsavedChangesGuard(dirty)`):
  - `beforeunload` covers reload, close and external links.
  - A capture-phase document click listener intercepts same-origin `<a>` clicks without modifier keys and shows a `Dialog` ("Discard unsaved changes?", `destructive-solid` Discard / Keep editing). On confirm, it continues with `router.push(href)`.
  - Back/forward can't be blocked. Activity keeps the draft in that case, which is a documented limit.
  - The click filter is a pure, unit-tested `shouldGuardNavigation()`.
- **Server actions** in `src/app/[locale]/dashboard/products/[id]/actions.ts`: `saveEditedVersionAction`, `approveVersionAction`, `unapproveVersionAction`.
  - Session, then `getShopForOwner`, then Zod-parse the input, then call the service.
  - Results are `{ ok: true, … } | { ok: false, error: 'notFound' | 'invalid' | 'unchanged' | 'unavailable', fields? }`.
  - `refresh()` on success. The redirect locale comes from the cookie, like the existing actions.

## Files touched
- **DB**: `src/server/db/schema.ts`, `drizzle/0008_*.sql` + meta, `src/server/dev/sample-descriptions.ts`
- **Services**: new `src/server/services/description-review.ts` (+ `.db.test.ts`); `descriptions.ts` (source, shared `prepareLongDescription`, DTO); `products.ts` (`hasNewDraft`)
- **Lib (pure, unit-tested)**:
  - new `src/lib/description-edit.ts`: the edit reducer (fields, bullets with stable ids, add/remove/move, long-description baseline), `isDirty`, `toEditPayload`, `editIssues()` (Zod issues → field codes), and `editedDescriptionSchema`
  - new `src/lib/editor-html.ts` (`normalizeEditorHtml`)
  - new `src/lib/navigation-guard.ts`
  - `generation-events.ts` (DTO)
- **App**: `src/app/[locale]/dashboard/products/[id]/page.tsx` (`searchParams` `v`, versions, layout), new `actions.ts` (+ `actions.test.ts`)
- **Components** (`src/components/products/`):
  - new: `description-editor.tsx`, `long-description-editor.tsx` (dynamic), `bullets-editor.tsx`, `review-actions.tsx`, `version-history.tsx`, `version-banner.tsx`, `new-draft-badge.tsx`, `unsaved-changes-dialog.tsx`, `use-unsaved-changes-guard.ts`
  - changed: `product-generation.tsx` (view/edit orchestration), `generation-view.tsx` / `generation-controls.tsx` (`editing` disables generation, secondary variant once a version exists), `description-panel.tsx` (source/model meta line), `product-table.tsx`, `product-cards.tsx`
- **Styleguide**: `src/components/dev/generation-demos.tsx` (or a new `review-demos.tsx`)
- **Messages**: `messages/ro.json`, `messages/en.json`
- **Deps**: Tiptap packages (exact pins) in `package.json`
- **Docs**:
  - `docs/phase-1.md`: reorder to 6 → 6b → 7 → 5, mark 6 done at the end, add review decisions
  - `docs/architecture.md`: decision-log row with the measured bundle size
  - this plan saved as `docs/plans/task-6-review.md`, like tasks 3a, 3b and 4

## Tests first
**Unit** (`npm test`)
- `description-edit.test.ts`:
  - Initialization from a DTO.
  - Clean → dirty → clean again on revert, including the long-description baseline.
  - Bullets: add up to 6, remove down to 3, move at the boundaries, ids stay stable.
  - `toEditPayload` trims.
  - `editIssues`: 71-char title → `tooLong` with the overflow, empty field → `required`, empty bullet → `required` at its index, caps exceeded → `tooLong`.
  - The counter and the validator agree on trailing spaces.
- `editor-html.test.ts`: `<li><p>` unwrapping, and multi-paragraph `<li>` left alone.
- `navigation-guard.test.ts`: same-origin vs external, modifier keys, `target=_blank`, `download`, hash-only links.
- `generation-events.test.ts`: the DTO with `source` and a nullable `model`.
- `actions.test.ts`:
  - Unauthenticated → redirect.
  - Bad input → `invalid` with field codes.
  - Each service error → its code.
  - The shop always comes from the session.

**DB** (`npm run test:db`)
- `schema.db.test.ts`:
  - `source` defaults to `generated`.
  - The edited ⇔ parent CHECK.
  - A generated row without a model is rejected.
  - A parent from another product is rejected (composite FK).
  - The one-approved index (exists).
- `description-review.db.test.ts`:
  - **save**:
    - Creates v(n+1) as an edited draft with its parent link and the parent's language.
    - Editing from v1 while v3 exists → v4 with parent v1.
    - `<script>` and attributes are stripped.
    - Over-limit and over-cap → validation codes.
    - Empty text after sanitizing → `required`.
    - Unchanged → error.
    - Another shop's product, or a parent from another product → not found.
    - The approved version stays untouched.
  - **approve**:
    - Draft → approved with `approved_at`.
    - The previous approved version is demoted in the same transaction.
    - Re-approving is idempotent.
    - Two concurrent approvals (`Promise.all`) → exactly one approved.
    - Ownership.
  - **unapprove**: approved → draft (product status draft); no-op when nothing is approved; ownership.
  - **listVersions**: order, source, `parentVersion`, ownership.
- `descriptions.db.test.ts`: generation saves `source = 'generated'`, with a null parent.
- `products.db.test.ts`:
  - `hasNewDraft` is true for approved v2 + draft v3, and false when the approved version is the latest or when nothing is approved.
  - The status counts don't change.
  - `getProduct` exposes `hasNewDraft`.
- Sample seed: rows get `source = 'sample'`.

**Styleguide**: editing (clean), unsaved changes plus the leave dialog, over-limit, the bullets at 3 and at 6, the history list, the read-only older version, approved + new-draft badges.

## Additions from review (approved)
1. **Discard + Activity**: both the Discard button and confirming the leave dialog dispatch a `reset` to the editor reducer (and leave edit mode) *before* `router.push`, so a page kept alive by `<Activity>` never shows discarded edits. Unit test: `reset` returns to the base state, and `isDirty` is false afterwards. Manual check: edit → leave via the sidebar → Discard → come back → no edits.
2. **Untouched fields stay byte-identical**: `toEditPayload` sends the original stored value for every field that isn't dirty, especially `longDescription`, which Tiptap re-serializes on load. Only a dirty long description goes through `normalizeEditorHtml`. The server's `unchanged` check applies the same sanitize + normalize to both sides. Unit test: an untouched long description is sent exactly as stored. DB test: re-saving the stored values → `unchanged`.
3. **approveVersion is product-scoped**: inside the locked transaction, `WHERE id = $descriptionId AND product_id = $productId`. DB test: a version from another product of the same shop → not found.
4. **Saving from `?v=n`**: navigate to the latest version (drop `v`, keep the list params) and show the new version.
5. **Sign-out**: guard the sign-out button too, through a small `confirmLeave` context the guard provides; `useSignOut` asks it first if it's present. If that turns out invasive, document it as a known limit next to back/forward.
- Migration: the user applies 0008 on Neon themselves before merge; I report when 0008 is committed and passing locally.

## Order of work
1. Save this plan to `docs/plans/task-6-review.md`; reorder `docs/phase-1.md`.
2. Schema and migration: tests → generate 0008 → hand-add the backfill → `db:migrate` locally.
3. Services and `hasNewDraft`: DB tests (red) → implement.
4. Pure client lib: unit tests (red) → implement.
5. Install Tiptap (after checking peer deps), then the editor component.
6. Actions (tests first) → UI, messages, styleguide.
7. Architecture decision log with the measured chunk size.

## Verification
- `npm run typecheck && npm run lint && npm test` and `npm run test:db` all pass.
- `npm run build`: confirm the Tiptap chunk loads only on Edit, and record its gzipped size.
- Manual run on the seed shop (`db:seed`, `db:seed:descriptions`):
  - Approve a draft.
  - Edit → save → see v(n+1) "Edited from vN" and the "new draft" badge in the list (table and cards).
  - Open v1 → Edit from this version → save.
  - Unapprove.
  - Try to leave with unsaved changes (sidebar link, reload).
  - Push a field over the limit → Save blocked.
- `npm run screenshots` on the product page (latest, `?v=1`, editing) and the list, at 375/768/1280, light and dark.

## Out of scope / Later
Diff between versions, autosave, collaboration, export (Task 7), Prompt v2 (6b), JSON/REST routes for review, an "approved with new draft" list filter, history pagination, an e2e test for the review flow (Task 8).
