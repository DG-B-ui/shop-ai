# Task 4: product page + streamed generation + usage limits (plan)

## Context

Task 1 built `generateDescription({ shopId, productId })`. It makes one blocking `messages.create` call with structured output, validates with Zod, retries once, and saves a draft. A JSON route `POST /api/products/[productId]/descriptions` exposes it. Nothing in the UI calls it yet, and `/dashboard/products/[id]` is still a placeholder. Nothing limits how much it is used, so any signed-in user can spend API credits without limit.

Task 4 adds:
- a product page where the owner watches the description appear field by field,
- a cancel button,
- daily usage limits (per user and for the whole app), and
- clean handling of the Anthropic workspace/org spend limit, which comes back as a 400, not a 429.

## Split

This is too big for one PR, so I propose two:

- **4a: service, streaming, limits.** Migration (`generation_attempts`), the quota, `streamObject` in `ai.ts`, error classification, the streaming generation service, the SSE route, updates to the JSON route, and the shared event encode/parse code. Fully tested, no UI. You can try it with `curl -N`.
- **4b: product page UI.** The product page, the client stream hook, the description panel, the live view, the counter, the error states, the messages and the styleguide.

4a is planned in detail below. 4b is outlined at the end and gets its own plan once 4a is merged.

Note: the brief mentions `src/server/ai/*`. That folder doesn't exist. The code lives in `src/server/services/ai.ts`, `src/server/prompts/description.ts` and `src/lib/description-output.ts`.

---

## 4a decisions

### 0. Thinking, effort and max_tokens (decided in 4a)

**Problem.** Task 1 sends no `thinking` or `effort`, so Haiku 5.5 runs adaptive thinking at its default effort, `medium`. Thinking counts toward `max_tokens`. The one real call so far used 1,776 output tokens against a cap of 2,000, so a longer product will soon hit `max_tokens`. With streaming, thinking also means seconds of silence before the first delta.

**Decision: `output_config.effort: "low"`, `thinking` left unset (adaptive), `max_tokens: 4000`.**
- **`effort: "low"`.** The Haiku 5.5 docs name effort as *the* lever: "To get less thinking, lower the effort level". They recommend `low` for "simple, high-volume requests" [effort], and say that prompting the model to answer directly didn't stop it thinking [steering]. At `low` the model "can skip thinking entirely for simpler problems" [effort]. A product description from given facts with a fixed schema is that kind of task. The quality check is the before/after run below.
- **Not `thinking: {type: "disabled"}`.** Haiku 5.5 accepts it at effort ≤ high, but Sonnet 5.5 and Opus 5.5 return a 400 for it [errors § Thinking cannot be disabled]. `ANTHROPIC_MODEL` is meant to switch to Sonnet for quality and production, and `disabled` would break that switch. `effort` works on all three [effort].
- **`max_tokens: 4000`.** That is about 2.25× the largest output seen so far, so there's room for thinking plus the answer. It still stops a runaway generation: the worst case is ≈ $0.002 on Haiku and ≈ $0.04 on Sonnet. The docs advise leaving room because thinking counts toward `max_tokens` [steering § Cost control]. `max_tokens` doesn't affect rate limits (OTPM counts only tokens actually generated) [rate-limits].
- **Plumbing.** `streamObject` gets `effort?` and `thinking?: "adaptive" | "disabled"` options; `thinking` is used only by the measurement script. `descriptions.ts` sets `EFFORT = "low"` and `MAX_TOKENS = 4000` as constants next to the prompt.
- **Thinking tokens are recorded.** `usage.output_tokens_details.thinking_tokens` (on the final `message_delta` when streaming [steering § Pricing]) is summed into `AiUsage.thinkingTokens` and stored in a nullable `generation_attempts.thinking_tokens` column. This shows how much of each generation's output is thinking.

**Measurement (manual, real API, your local dev key; numbers go in the PR).**
- New `scripts/measure-generation.ts` (`npm run ai:measure -- [productId…]`). It has the same localhost-only `DATABASE_URL` guard as the seed scripts; with no ids it picks 3 seed products of different lengths (shortest, median and longest `current_description`). It writes nothing to the DB and doesn't touch the quota.
- For each product it runs three configs through `ai.ts` `streamObject`, the real code path:

| Config | Settings | Role |
|---|---|---|
| **A, before** | Task 1 as-is: no effort (= `medium`), 2000 | baseline |
| **B, after** | `effort: "low"`, 4000 | the decision |
| **C, reference** | B + `thinking: disabled` (Haiku only) | the floor for time-to-first-delta (TTFD); not shipped |

- Per run it prints a markdown table row: input tokens, output tokens, thinking tokens, TTFD (request start → first text delta), total time, `stop_reason`, Zod-valid, retry used.
- It then prints the three outputs per product side by side so quality can be compared by eye: facts only, ș/ț, length, no hedging.
- Cost: 9 calls ≈ $0.01 on Haiku.
- If B is clearly worse than A in quality, or still hits `max_tokens`, I'll report that before merging instead of shipping B.

**Result** (2026-11-12, `claude-haiku-5-5`, the 3 seed products with the shortest, median and longest original description; the seed shop's description language was English):

| Product | Config | Input | Output | Thinking | TTFD | Total | Valid |
|---|---|---:|---:|---:|---:|---:|---|
| Cremă de mâini cu gălbenele | A | 1098 | 900 | 522 | 3.3 s | 4.9 s | yes |
| | **B** | 1098 | **466** | **0** | **0.8 s** | **2.8 s** | yes |
| | C | 1097 | 562 | 0 | 1.5 s | 4.1 s | yes |
| Colivie pentru papagali | A | 1159 | 901 | 529 | 3.6 s | 5.2 s | yes |
| | **B** | 1159 | **311** | **0** | **0.6 s** | **1.9 s** | yes |
| | C | 1158 | 432 | 0 | 0.9 s | 2.8 s | yes |
| Cană ceramică cu capac din bambus | A | 1221 | 1259 | 811 | 5.3 s | 6.8 s | yes |
| | **B** | 1221 | **472** | **0** | **0.8 s** | **2.6 s** | yes |
| | C | 1220 | 551 | 0 | 1.6 s | 3.8 s | yes |

- All runs ended with `end_turn` and none needed a retry.
- A first, partly lost run had the same pattern, with A reaching 1,400 output tokens, so the 2,000 cap really was close to failing.
- At `low` effort Haiku skipped thinking on all three products.
- Quality, read side by side: B is as factual as A.
- C (thinking off) invented the most claims ("quick-absorbing texture", "spacious home") and wasn't faster than B.
- B is shipped. At the measured tokens a generation costs about $0.0003 on Haiku, and about $2 / month at the 200/day global cap.
- Not exercised: the Romanian prompt (ș/ț), because the shop is set to English.

### 1. Streaming approach: structured outputs + `text_delta` + a partial JSON parser

- Keep the Task 1 request (`output_config.format` json_schema from `descriptionOutputSchema`, the same system prompt per language, the same model resolution) with §0's `effort` and `max_tokens` added. The only transport change is `client.messages.stream(params, { signal })` instead of `create`. The text deltas are the JSON being written; structured outputs work while streaming [structured-outputs].
- Structured outputs write the properties in schema order (title → shortDescription → longDescription → bullets → metaDescription), so "field by field" happens on its own.
- Each delta is appended to a buffer. The buffer is parsed with a tolerant partial-JSON parser into a `DeepPartial<DescriptionOutput>`, and only the fields that changed are emitted.
- **Rejected: a tool with `input_json_delta`.** It needs forced `tool_choice`, which returns a 400 on Sonnet 5.5 / Opus 5.5 [errors § Forced tool use not supported; define-tools § Forcing tool use], the models we'd switch to for quality. With `auto` the model might not call the tool at all. Structured outputs keep the grammar-constrained JSON we already rely on and the same request shape, so the Task 1 behaviour stays the same.
- **Parser (changed during implementation).** The plan was to wrap the SDK's vendored `_vendor/partial-json-parser`. Probing it showed that it drops strings that are still being written: `{"title":"Cană` parses to `{}`. A long description would therefore only appear once complete. So `src/server/services/partial-json.ts` is our own small tolerant parser (`parsePartialJson(text): unknown | undefined`), with no new dependency:
  - It keeps a string that is still being written and drops an escape cut off mid-sequence.
  - It drops unfinished keys, numbers and literals.
  - It returns undefined for broken JSON and never throws.
- **Field deltas** (`src/lib/description-stream.ts`, pure, shared by server and client):
  - `diffPartial(prev, next): FieldDelta[]` with `FieldDelta = { field: "title"|"shortDescription"|"longDescription"|"metaDescription", append | set } | { field: "bullets", index, append | set }`. A field gets `append` when the new value extends the old one, else `set`, since the parser can rewrite the tail of a string, e.g. at an escape.
  - `applyDeltas(partial, deltas)` on the client.
  - Appends keep the stream small. Full snapshots of a 2 KB long description on every token would add up to about 1 MB.

### 2. Validation, retry, refusal, max_tokens (same rules as Task 1)

- When the stream ends, `finalMessage()` gives us `stop_reason`, usage and model:
  - `refusal` → `AiRefusalError`, no retry.
  - `max_tokens` → `AiOutputError` (code `max_tokens`), no retry.
  - Otherwise, the full text goes through `JSON.parse` and the Zod schema (the same `parseOutput` as `generateObject`, moved into a shared helper).
- **On a Zod failure: one retry, and it also streams.** It is the same loop with the extra assistant and user messages (the exact text Task 1 uses). The service emits a `retrying` event. The UI clears the fields and shows "Fixing a formatting problem, one more try…", then the fields stream again. A blocking retry would leave the user staring at stale fields for 5–15 s with no feedback.
- Tokens are summed over both calls. `apiCalls` is 1 or 2.
- After validation, `sanitizeDescriptionHtml(longDescription)` runs, along with the empty-after-sanitize check, exactly as today.
- ș/ț: the prompt rule is unchanged, and the output is never normalised.
- During streaming the client never renders model HTML. The live long description is shown as plain text with tags stripped (React text, so no XSS). Only the saved, server-sanitized value is rendered as HTML.

### 3. `ai.ts` additions (still the only module that uses the SDK)

- `streamObject<T>(prompt, schema, { system, maxTokens, model, signal })` returns an `AsyncGenerator<StreamObjectEvent<T>>`:
  - `{ type: "text", text }`: the raw delta. The partial parsing lives in the service, so `ai.ts` stays generic.
  - `{ type: "retry", reason }`
  - `{ type: "final", data, model, usage, stopReason, apiCalls }`
- Usage is tracked from `message_start` / `message_delta` events, so a failure or an abort still reports the tokens used so far.
- **Errors.** All errors are `AiError` subclasses with `code: AiErrorCode` and `usage` (the tokens so far). `classifyAiError(err)` uses the SDK's typed classes (`BadRequestError`, `RateLimitError`, `InternalServerError`, `APIConnectionError`, `APIConnectionTimeoutError`, `APIUserAbortError`), named exports from `@anthropic-ai/sdk`.

| Code | When | Retried by us? |
|---|---|---|
| `spend_limit_workspace` | 400 `invalid_request_error`, message starts with "You have reached your specified workspace API usage limits" | never |
| `spend_limit_org` | 400 `invalid_request_error`, message starts with "You have reached your specified API usage limits" | never |
| `spend_limit_tier` | 429 `rate_limit_error` with `error.details.error_code === "enforced_spend_limit_reached"` (the tier's monthly cap; no `retry-after`) | never (the SDK's automatic retries can't succeed either) |
| `rate_limited` | any other 429 | no (the SDK's built-in 2 retries apply before the stream starts) |
| `overloaded` | 529, or an `overloaded_error` event mid-stream | no (same as above) |
| `api_error` | other 5xx / unknown `APIError` | no |
| `network` | connection error / timeout | no |
| `refusal` | `stop_reason: "refusal"` | no |
| `max_tokens` | `stop_reason: "max_tokens"` | no |
| `invalid_output` | Zod failure after the retry, or empty after sanitizing | (already retried once) |
| `cancelled` | the abort signal fired / `APIUserAbortError` | no |
| `config` | missing API key, 401/403 | no |

  - The spend-limit check reads the message and `details` from the error body (`err.error.error`), not from the formatted `err.message`. Other 400s map to `api_error`.
  - Sources: the two 400 message prefixes and the tier-cap 429 shape are quoted from [rate-limits § Setting your own spend limit / Reaching your spend cap]; [errors § HTTP errors] confirms that a spend limit returns a 400.
  - The SDK never retries a 400, so a spend-limit error is never retried.
- `generateObject` and `generateText` stay unchanged, and so do their tests. They share `parseOutput` and the retry-message builder with `streamObject`.

### 4. `generation_attempts` table (migration `0007_generation_attempts`)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `user_id` | text, fk `user` **on delete set null**, nullable | Deleting an account doesn't shrink today's global count. |
| `shop_id` | uuid, fk `shops` on delete set null, nullable | |
| `product_id` | uuid, fk `products` on delete set null, nullable | Deleting a product can't hand quota back. |
| `status` | enum `generation_status`: `pending`, `succeeded`, `failed`, `cancelled` | |
| `model` | text not null | The requested model, replaced by the response model once known. |
| `input_tokens`, `output_tokens` | int not null default 0 | Summed over API calls, partial on failure/cancel. |
| `thinking_tokens` | int null | Part of `output_tokens`, from `output_tokens_details.thinking_tokens`; null if the API didn't report it. |
| `api_calls` | int not null default 0 | 1, or 2 with the retry. |
| `stop_reason` | text null | From the last call. |
| `error_code` | text null | An `AiErrorCode`. |
| `description_id` | uuid fk `product_descriptions` on delete set null | Set on success. |
| `created_at` / `finished_at` | timestamptz | `created_at` is what the quota counts by. |

- Indexes: `(created_at)` for the global count, `(user_id, created_at)` for the per-user count.
- This also covers the Phase 2 items "log attempts, stop_reason and usage per attempt" and "track tokens for failed generations". I'll strike them from "Later" in `docs/phase-1.md`.
- Sample descriptions (`model: "sample"`) are `product_descriptions` rows, never attempts, so they can't count. A DB test pins this.

### 5. Quota service (`src/server/services/generation-quota.ts`)

- **Limits.** `GENERATION_DAILY_LIMIT_PER_USER` (default 10) and `GENERATION_DAILY_LIMIT_GLOBAL` (default 200) come from env and are parsed with Zod (non-negative int). `0` disables generation. A bad value throws, so a misconfiguration is loud. Both go in `.env.example` and `.env.test`.
- **Day boundary** (pure, in `src/lib/bucharest-day.ts`):
  - `bucharestDayStart(now)` and `nextBucharestMidnight(now)` use `Intl.DateTimeFormat` with `Europe/Bucharest`, so DST is handled.
  - The service takes an optional `now` so the DB tests can control the day.
- **`getGenerationQuota({ userId, now })`** → `{ perUser: { limit, used }, global: { limit, used }, remaining, blockedBy: "user" | "global" | null, resetsAt }`. `remaining` = min(user remaining, global remaining).
- **`reserveGenerationAttempt({ userId, shopId, productId, model, now })`**, all in one transaction:
  1. `select pg_advisory_xact_lock(<constant key>)`
  2. count the attempts since the day start: the user's, and all of them
  3. if either limit is reached, throw `QuotaExceededError({ scope: "user" | "global", resetsAt })`
  4. otherwise insert a `pending` row and commit
- **Why an advisory lock.** The global cap involves every user, so a per-user row lock wouldn't protect it. One transaction-scoped lock serializes only this check-and-insert (milliseconds, never held during the API call), and it is released on commit or rollback. It works with Neon's pooler, which runs in transaction mode.
  - Rejected: `SERIALIZABLE` with retry loops (more code, retry semantics); a counters table with `SELECT … FOR UPDATE` (a second source of truth).
- **Every attempt counts:** success, failure, cancel and spend-limit alike. Each one is reserved before the call. A crashed process leaves a `pending` row, which still counts. That is the safe direction.
- `finishGenerationAttempt(id, { status, usage, apiCalls, stopReason, errorCode, model, descriptionId })` records how the attempt ended.

### 6. Description service (`src/server/services/descriptions.ts`)

- **`startDescriptionGeneration({ userId, shopId, productId, signal })`**. Ownership check (same query as today), then `reserveGenerationAttempt`.
  - It throws `ProductNotFoundError` before reserving, so another shop's product records nothing, or `QuotaExceededError`.
  - Otherwise it returns `{ attemptId, quota, events }`, where `events` is an `AsyncIterable<GenerationEvent>`. The pre-stream errors become proper HTTP statuses, and only the work that follows streams.
- **`GenerationEvent`** (`src/lib/generation-events.ts`, a Zod discriminated union):
  - `started { remaining }`
  - `delta { deltas: FieldDelta[] }`
  - `retrying`
  - `done { description: DescriptionDto, remaining }`
  - `error { code: GenerationErrorCode }`

  `GenerationErrorCode` is the public subset: the three spend-limit codes become `spend_limit`, and `config` becomes `unavailable`.
- **Inside `events`:** `streamObject` → buffer → `parsePartialJson` → `diffPartial` → `delta` events, throttled to one every ~50 ms (the last one is always flushed).
  - **On `final`:** sanitize, insert the draft (same versioned insert as today, never touching an approved row), then `finishGenerationAttempt(succeeded, descriptionId)` and `done`.
  - **On an `AiError`:** `finish(failed or cancelled, partial usage, code)`. Then `error`, except for a cancel, where nobody is listening.
  - **Safety net:** a `finally` marks the attempt `cancelled` if the consumer stops iterating early.
  - Insert and finish run in one transaction, so a saved draft always has a `succeeded` attempt.
- **`generateDescription({ userId, shopId, productId, signal? })`** is kept for the JSON door and the future API/MCP. It consumes the events and returns the row.
  - *Changed during implementation:* instead of a new `GenerationFailedError`, it rethrows the original `AiError`. `AiOutputError` and `AiRefusalError` are now subclasses that carry a `code` and the usage.
  - This way the Task 1 assertions (`toBeInstanceOf(AiOutputError)`, the route's 502 cases) stay as they are, and the doors map `error.code` to a status.

  **Signature change:** it now needs `userId` for the quota.

### 7. Routes (thin)

- **New: `POST /api/products/[productId]/descriptions/stream`.**
  1. Session, uuid param, shop: same checks as today.
  2. `startDescriptionGeneration`. A pre-stream failure returns translated JSON:
     - 404 `productNotFound`
     - 429 `{ error, code: "quota_user" | "quota_global", resetsAt }`
  3. On success, return a `ReadableStream` built from `events`, encoded with `encodeEvent` (`event: <type>\ndata: <json>\n\n`).
  - Headers: `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`.
  - Cancel: one `AbortController`, aborted by `request.signal` (the client disconnected or called `controller.abort()`) and by the stream's `cancel()`. It is passed through the service to `ai.ts`, which aborts the Anthropic request. Nothing is saved, and the attempt becomes `cancelled`.
  - `export const maxDuration = 60`.
- **Client side:** `fetch` + `response.body` reader + `parseEventStream` (an incremental parser in the same `generation-events.ts`). It handles events split across chunks and validates each one with the Zod union. `EventSource` is not used: it can only do GET and can't be aborted cleanly.
- **The existing JSON route** passes `userId`, adds 429 for quota, and maps `GenerationFailedError` codes to statuses: `spend_limit` → 503, `rate_limited`/`overloaded` → 503, `refusal`/`invalid_output`/`max_tokens` → 502. Each gets a translated `ApiErrors.*` message.
- **New `ApiErrors` keys (RO + EN):**
  - `quotaUser`
  - `quotaGlobal` ("The demo has reached today's limit…")
  - `spendLimit` ("The demo has reached its limit for this month, try again later.")
  - `rateLimited`
  - `overloaded`
  - `network`
  - `refusal`
  - `maxTokens`
  - `unavailable`

  The UI messages in 4b reuse the same codes.

---

## 4a tests (written first, run red)

**Unit**
- `src/lib/generation-events.test.ts`:
  - encode→parse round trip for every event type
  - an event split across 2–3 chunks, several events in one chunk, `\r\n` line endings
  - unknown or malformed event → rejected
  - a trailing partial chunk is held until it completes
- `src/lib/description-stream.test.ts`:
  - `diffPartial`: a new field gives `set`, a growing string gives `append`, a rewritten tail gives `set`, a new bullet index, unchanged fields give nothing
  - `applyDeltas` rebuilds the final object from a recorded sequence of partials
- `src/server/services/partial-json.test.ts`:
  - the partial parser on prefixes of a real output: mid-key, mid-string, mid-escape (`\"`, `\u021`), inside the bullets array, a complete object
  - always returns an object or `undefined`, never throws
- `src/lib/bucharest-day.test.ts`:
  - winter (UTC+2): 21:59Z vs 22:00Z
  - summer (UTC+3): 20:59Z vs 21:00Z
  - DST start (2026-03-29) and end (2026-10-25) days
  - `nextBucharestMidnight`
- `src/server/services/ai.test.ts` (new `streamObject` block, mocked `messages.stream` with fixture streams; existing blocks untouched):
  - yields text deltas, then `final` with data/model/usage
  - passes `signal` and the same params as `generateObject`
  - Zod failure → `retry` event, a second streamed call with the Task 1 retry messages, usage summed, `apiCalls` 2
  - invalid twice → `invalid_output`
  - `max_tokens` / `refusal` → no retry, correct codes
  - sends `output_config.effort` when given and `thinking` only when given; `thinkingTokens` summed from `output_tokens_details`
  - classification: workspace spend limit and org spend limit (real `BadRequestError` instances with the documented bodies), the tier-cap 429 with `enforced_spend_limit_reached` → `spend_limit_tier`, a plain 429 → `rate_limited`, a different 400 → `api_error`, 529, 500, connection error, timeout, abort → `cancelled`, missing key → `config`
  - an error thrown mid-stream after some deltas → the error carries the partial usage
- Fixture builder `src/server/services/__fixtures__/anthropic-stream.ts`: `fakeMessageStream({ chunks, stopReason, usage, model, failAfter?, error? })` implements async iteration over SDK events plus `finalMessage()` and reacts to the abort signal.

**DB** (`npm run test:db`)
- `generation-quota.db.test.ts`:
  - user at 9 → reserve OK, at 10 → `QuotaExceededError("user")`
  - global at 199 from other users → OK, at 200 → `("global")`
  - failed and cancelled rows count
  - `model: "sample"` description rows don't count
  - yesterday's rows (Bucharest day) don't count
  - limit `0` blocks
  - **concurrency:** user at 9, two `reserve` calls at once (`Promise.all`, separate pool connections) → exactly one row, one error; the same at the global cap
  - `getGenerationQuota` numbers and `resetsAt`
- `descriptions.db.test.ts` (updated, see below), plus:
  - one `succeeded` attempt with tokens and `description_id` on success
  - a `failed` attempt with partial tokens and `error_code` on invalid output, spend limit and 429; no description saved
  - cancel mid-stream → `cancelled` attempt, no description
  - another shop's product → `ProductNotFoundError`, **no attempt row**, Claude not called
  - quota exceeded → Claude not called, no new row
  - the event sequence (`started`, ≥1 `delta`, `retrying` when applicable, `done` with the saved row)
  - an approved version stays untouched (kept)
- Route tests:
  - `descriptions/stream/route.test.ts` (service mocked): 401/400/404/429 JSON before streaming; SSE headers; the body parses back into the service's events; an aborted request signal aborts the service signal
  - `descriptions/route.test.ts`: the new 429/503 cases

**Existing tests that change on purpose** (assertions kept, only what the new behaviour requires):
- `descriptions.db.test.ts`: the SDK mock goes from `messages.create` responses to `messages.stream` fixtures (the service now streams), and every call passes `userId` (the signature change). One assertion changes value: `params.max_tokens` goes from `2000` to `4000`, and the same test now also checks `output_config.effort === "low"` (§0). Every other assertion stays.
- `descriptions/route.test.ts`: `generateDescription` is now called with `userId` and the request's `signal`, and `generation-quota` is mocked (the route imports `QuotaExceededError`). The existing 502 cases are unchanged (see §6).
- `products.db.test.ts`: nothing changes in 4a.
- `ai.test.ts`: existing tests unchanged.

## 4a files

- New:
  - `drizzle/0007_generation_attempts.sql` (+ snapshot)
  - `src/lib/{generation-events,description-stream,bucharest-day}.ts` (+ tests)
  - `src/server/services/{generation-quota,partial-json}.ts` (+ tests)
  - `src/server/services/__fixtures__/anthropic-stream.ts`
  - `src/app/api/products/[productId]/descriptions/stream/route.ts` (+ test)
  - `scripts/measure-generation.ts` + `ai:measure` npm script (manual, real API; no test, since it only calls `streamObject` and prints)
- Changed:
  - `src/server/db/schema.ts`
  - `src/server/services/ai.ts` (+ test)
  - `src/server/services/descriptions.ts` (+ db test)
  - `descriptions/route.ts` (+ test)
  - `src/server/db/test/fixtures.ts` (`addAttempt` builder)
  - `messages/{ro,en}.json` (`ApiErrors`)
  - `.env.example`, `.env.test`
- Docs:
  - `docs/plans/task-4-product-page.md` (this plan)
  - `docs/architecture.md`: a decision-log row covering streaming via structured outputs + partial JSON, effort `low` + `max_tokens` 4000 (with the measured numbers), the attempts table, the quota with an advisory lock, and spend-limit detection. The model facts in it link to the docs pages listed under Sources. The Environments table's "Production: Sonnet" is out of date (CLAUDE.md says Haiku for now); I'll align it in the same edit.
  - `docs/phase-1.md` (split task 4 into 4a/4b, strike the two "Later" items covered)
  - `CLAUDE.md` (new env vars; `npm run ai:measure` in Commands, marked "real API, manual only")
  - `package.json` (`ai:measure` script only; no new dependencies)

## 4a steps

0. Copy this plan to `docs/plans/task-4-product-page.md`.
1. Pure units (events, deltas, Bucharest day, partial JSON): tests red → implement → green.
2. `ai.ts` `streamObject` + classification: tests red → implement → green.
3. Schema + `npm run db:generate -- --name=generation_attempts`; quota DB tests red → implement → green.
4. Update the description DB tests (mock swap + `userId`), add the new ones, red → service → green.
5. Routes + tests; messages.
6. Measurement script; you run it (or I do with your local key, if you allow it) and the numbers go into the PR description and the architecture row.
7. Docs. Then `npm run typecheck && npm run lint && npm test && npm run test:db`, and `npm run build`.

Migration `0007` is additive (a new enum, a new table, indexes). You apply it to Neon before merging, as with `0006`.

## 4a verification

- All commands green.
- Manual run with your local dev key, after `npm run db:migrate`:

  ```
  curl -N -X POST -b "<session cookie>" http://localhost:3000/api/products/<id>/descriptions/stream
  ```

  You should see `started`, a run of `delta` events, and `done`. Ctrl-C mid-stream should leave a `cancelled` attempt in `db:studio` and no new version.
- After 10 runs you should get a 429 `quota_user`. To test the global cap, set `GENERATION_DAILY_LIMIT_GLOBAL=1`.
- The spend-limit path is covered by the mocked-error tests, since it can't be triggered safely for real.

- `npm run ai:measure` gives the before/after table (§0) for the PR.

**Cost per generation** (upper bound). This uses the Task 1 call's 1,343 input and 1,776 output tokens; output includes thinking, which effort `low` should reduce. Prices are from [pricing], for prompts ≤ 100K tokens on Haiku.

| Model | Price per M (input / output) | Per generation | 10/day (one user) | 200/day (global cap) |
|---|---|---|---|---|
| `claude-haiku-5-5` | $0.10 / $0.50 | **≈ $0.001** | ≈ $0.01 | ≈ $0.20 |
| `claude-sonnet-5-5` | $2 / $10 | **≈ $0.02** | ≈ $0.20 | ≈ $4 |

A retry roughly doubles the cost of that generation. The measured numbers replace these estimates in the PR.

## Sources (fetched 2026-11-12; linked from `docs/architecture.md`)

- [pricing]: https://platform.claude.com/docs/en/about-claude/pricing
  - Haiku 5.5: $0.10 / $0.50 per MTok (prompts ≤ 100K; $0.50 / $2.50 above).
  - Sonnet 5.5: $2 / $10.
- [effort]: https://platform.claude.com/docs/en/build-with-claude/effort
  - Haiku 5.5 default `medium`; "Thinking is on by default and counts toward `max_tokens`".
  - "To get less thinking, lower the effort level".
  - `disabled` allowed at ≤ high on Haiku 5.5.
  - Sonnet 5.5 default `high`; effort supported on Haiku / Sonnet / Opus 5.5.
- [steering]: https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost
  - Thinking is adaptive.
  - A prompt to answer directly didn't stop Haiku 5.5 from thinking.
  - `max_tokens` caps thinking + text.
  - `output_tokens_details.thinking_tokens` is on the final `message_delta` when streaming.
- [errors]: https://platform.claude.com/docs/en/api/errors
  - A spend limit → 400 `invalid_request_error`.
  - "Thinking cannot be disabled" (Opus 5.5 400; Sonnet 5.5 400, use `between_tools`; Haiku 5.5 accepts `disabled`).
  - "Forced tool use not supported" (Fable 5.2, Mythos 5.2, Opus 5.5, Sonnet 5.5, Fable 5.1, Mythos 5.1 → 400).
  - Mid-stream errors arrive as SSE error events.
- [define-tools]: https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools#forcing-tool-use (the same forced-tool table; Haiku 5.5 accepts forced tools but skips thinking).
- [rate-limits]: https://platform.claude.com/docs/en/api/rate-limits
  - The exact spend-limit message prefixes (workspace / org).
  - The tier spend-cap 429 with `details.error_code: "enforced_spend_limit_reached"` and no `retry-after`.
  - OTPM ignores `max_tokens`.
- [structured-outputs]: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- Not verified in the docs: that structured outputs write properties in schema order. I'm relying on the SDK/grammar behaviour, and the measurement run confirms it (the deltas arrive title → … → metaDescription).

---

## 4b outline (planned in detail after 4a)

- **Data.** `getProduct` grows into a product detail (name, SKU, category, price, imageUrl, currentDescription, status) plus `latestDescription` (the highest version, draft or approved). That is an intentional change to `products.db.test.ts` (new fields, plus a latest-version test). `getGenerationQuota` feeds the counter.
- **Product page.** `ProductThumbnail` (larger size), meta list, the CSV description in a native `<details>`, `DescriptionStatusBadge`.
- **Description panel.**
  - Every field with a character count vs. its limit (70/300/160; bullets 3–6).
  - Version and date.
  - Long description rendered from the sanitized HTML.
  - `EmptyState` when there is no version.
- **Client hook `useDescriptionStream`.** `fetch` + `parseEventStream` + `applyDeltas`, an `AbortController` for Cancel, and a state machine: idle → streaming → retrying → done / error / cancelled.
- **Live view.**
  - Per field: "writing…" on the field currently growing; done fields get a check.
  - Long description shown as stripped text while streaming.
  - Fields update in an `aria-live="polite"` region (phase announcements, not every token).
  - Blinking caret and animations off under `prefers-reduced-motion`.
- **Generate button.** Generate/Regenerate, Cancel, "N generations left today".
  - When the limit is reached: disabled, with the reason and the reset time.
  - Error `Alert` per code, with retry where it makes sense (not for `spend_limit` or quota).
- **After `done`.** `toast.success`, then `router.refresh()`. The list page is dynamic (it reads the session) and has no `use cache`, so a refresh is enough; I'll confirm against `08-caching.md` / partial prefetching and add `revalidatePath` in the route if the list turns out to be cached.
- **Also in 4b.** RO + EN messages, styleguide entries for every state, and screenshots at 375/768/1280 in light and dark.

## Follow-ups (not in this task)

- Short-circuit generation for a while after a spend-limit error.
- An admin view of the attempts.
- A cleanup job for stale `pending` rows.
- A pricing table / cost column (Phase 2).

---

## 4b plan (approved 2026-11-12)

### Context

4a shipped the streaming service, the SSE route (`POST /api/products/[productId]/descriptions/stream`), the daily limits and the shared event code (`src/lib/generation-events.ts`, `src/lib/description-stream.ts`). Nothing in the UI uses them. `/dashboard/products/[id]` is still a placeholder (name, SKU, badge, "coming soon"). 4b makes it the real product page: the owner sees the product and its latest description, clicks Generate, watches the fields being written, and gets a new draft.

### Decisions

#### 1. Data (`src/server/services/products.ts`)

- `getProduct({ shopId, productId })` keeps its name and ownership rule (null for another shop or an unknown id, so the page 404s). It returns `ProductDetail`:
  `{ id, name, sku, category, brand, price, imageUrl, currentDescription, status, latestDescription: DescriptionDto | null }`.
- `latestDescription` is the highest `version`, draft or approved. It's a second query, scoped through a join on `products.shop_id`, run in `Promise.all` with the product query. It reuses `toDescriptionDto` from `descriptions.ts`.
- **The long description is re-sanitized on read** (`sanitizeDescriptionHtml`). Generated rows are sanitized at write time, but `db:seed:descriptions` inserts canned HTML without sanitizing. One allowlist pass per page view is cheap, and it means the page only ever renders HTML the server has just sanitized.
- The page also calls `getGenerationQuota({ userId })`. Only `{ remaining, blockedBy, resetsAt (ISO) }` goes to the client, as a `QuotaView` type in `src/lib/generation-ui.ts`.

#### 2. Pure client logic (in `src/lib/`, unit-tested in Node, no new dependencies)

Vitest runs in `node` and the repo has no jsdom or Testing Library. So the hook is a thin `useReducer` wrapper, and everything worth testing lives in pure modules:

- **`src/lib/generation-state.ts`: the state machine.**
  - `generationReducer(state, action)`. Phases:
    - `idle`
    - `streaming { partial, activeField }`
    - `retrying { partial, activeField }`: fields restart, and the notice stays on until the end
    - `done { description }`
    - `error { code }`
    - `cancelled`
  - Actions: `start`, `event` (a `GenerationEvent`), `quotaExceeded { scope, resetsAt }`, `failed { code }`, `cancelled`.
  - The state also carries `remaining` (from `started` / `done`) and `quotaBlock` (from a pre-stream 429).
  - Events that arrive after a terminal phase are ignored, so late chunks after an abort do nothing.
  - `activeField` is the last field touched by the latest delta batch.
  - `fieldProgress(state)` gives each field `pending | writing | done`. Fields before the active one in schema order are `done`, and all of them are `done` in `done`. `FIELD_ORDER` gets exported from `description-stream.ts` for this.
  - `UiErrorCode` = `GenerationErrorCode` ∪ `quota_user | quota_global | not_found | unauthorized`.
- **`src/lib/generation-client.ts`: `runGeneration({ productId, fetch, signal, dispatch })`.**
  - It does a `fetch` POST, then `response.body` reader → `TextDecoder` (stream mode) → `createEventStreamParser` → `dispatch`.
  - Responses before the stream starts:
    - 429 JSON `{ code, resetsAt }` → `quotaExceeded`
    - 404 → `not_found`
    - 401 → `unauthorized`
    - any other non-OK status → `unavailable`
  - Failures during or around the stream:
    - `fetch` rejects (not an abort) → `network`
    - the body ends without `done` or `error` → `network`
    - `InvalidStreamEventError` → `unavailable`
    - an abort at any point → `cancelled`
  - `fetch` is injected, so tests pass a fake that returns `new Response(ReadableStream)` with chunks split anywhere.
- **`src/lib/generation-ui.ts`: small tables and helpers the view uses.**
  - `GENERATION_ERROR_UI: Record<UiErrorCode, { messageKey, retry: boolean }>`.
    - `retry` is true for `rate_limited`, `overloaded`, `api_error`, `network`, `invalid_output` and `max_tokens`.
    - `retry` is false for `spend_limit`, `quota_*`, `refusal` (the same input would be refused again), `unavailable` (configuration, "try again later"), `not_found` and `unauthorized` (which gets a sign-in link instead).
    - Message text reuses the existing `ApiErrors.*` keys (`spendLimit`, `rateLimited`, …, `generationFailed` for `invalid_output`), so each code is translated once.
  - `effectiveQuota(serverQuota, state)`:
    - `remaining` = min(server, last event). Both only go down within a day, and the server value takes over after `router.refresh()`.
    - `blockedBy` = the 429 scope, else the server's `blockedBy`, else `"user"` when `remaining` is 0.
- **`src/lib/description-limits.ts`.**
  - `DESCRIPTION_LIMITS` (title 70, short 300, meta 160, bullets 3–6). `description-output.ts` switches to these constants; the schema values stay the same.
  - `fieldCount(field, text)` → `{ count, limit, over }`. It counts `text.trim().length`, the same measure Zod's `.max()` validates, so the counter and the validator agree.
  - `bulletsCount(n)` → `{ count, min, max, outOfRange }`.
- **`src/lib/description-text.ts`: `htmlToPlainText(html)`.**
  - Block tags (`p`, `h2`, `h3`, `li`, `br`) become line breaks; other tags are dropped.
  - An unclosed `<…` at the end (mid-stream) is dropped.
  - Basic entities (`&amp; &lt; &gt; &quot; &#39; &nbsp;`) are decoded.
  - Uses: the live long description, which is React text and never HTML, and the CSV `currentDescription` (Shopify `Body (HTML)`), shown as text and never as HTML.
- **Back link (`src/lib/product-list-params.ts`).**
  - `productDetailHref(id, params)` → `{ pathname: PRODUCTS_PATH/id, query: productListQuery(params) }`.
  - `productListHref(params)` → `{ pathname: PRODUCTS_PATH, query: productListQuery(params) }`.
  - `ProductTable` / `ProductCards` take the list params, so the product URL carries `q/status/page/sort`. The detail page parses its own `searchParams` with `parseProductListParams` and builds the back link from them. Defaults are left out, so an unfiltered list still links to plain `/dashboard/products/<id>`.

#### 3. Hook (`src/components/products/use-description-stream.ts`, client)

- `useReducer(generationReducer)`, with an `AbortController` in a ref.
- `generate()` starts a run; it also serves as "Try again". `cancel()` aborts.
- The effect cleanup aborts. With `cacheComponents`, Activity runs it when the page is hidden, so leaving the page mid-stream cancels the generation. Per 4a, the attempt still counts.
- On `done`: `toast.success`, then `router.refresh()`.
- The generation UI is keyed by `latestDescription?.id`, so state left over from a finished run resets once fresh server data arrives.

#### 4. Components (`src/components/products/`)

- **`ProductInfo`**: `ProductThumbnail` at `size={160}` (same fallback logic), a `<dl>` with SKU, category, brand and price (`useProductFormat`, RON), and `DescriptionStatusBadge`. The CSV description sits in a native `<details>` as `htmlToPlainText`, `whitespace-pre-line`. Missing values show `—`.
- **`DescriptionPanel`** (presentational; `mode: "saved" | "live"`):
  - Field order: title, short description, long description, bullets, meta description.
  - **Counts.** Title, short and meta show `CharCount` ("54 / 70"). Past the limit it turns `text-warning` with a `TriangleAlertIcon`, plus sr-only text "over the limit", so the warning isn't carried by color alone. Bullets show "4 bullets (3–6)" the same way. The long description has no limit, so it has no counter.
  - **Rendering.** `saved` mode: the long description is rendered from the server-sanitized HTML (`dangerouslySetInnerHTML`, styled with `[&_p]`, `[&_h2]`, `[&_ul]` selectors; no typography plugin). `live` mode: `htmlToPlainText`, React text only.
  - **Live state per field.** "Writing…" with a caret on the active field, a `CircleCheckIcon` on finished fields, and nothing on pending ones.
  - **Caret.** A `caret-blink` keyframe plus an `--animate-caret-blink` theme entry in `globals.css`, with `motion-reduce:animate-none`. This adds no color tokens, so the both-themes rule doesn't apply.
  - **Header.** "Version N · date" (`format.dateTime`) and the status badge.
  - `EmptyState` (h3, `SparklesIcon`) when there's no version and nothing is streaming.
- **`GenerationControls`**:
  - The button reads Generate, or Regenerate when a version exists. Cancel (outline) shows while streaming, and the Generate button shows a `Spinner` meanwhile.
  - Counter: "{n, plural} generations left today".
  - **When a limit is reached:**
    - The button is disabled, with `aria-describedby` pointing at the reason.
    - The reason is user ("You've used today's generations") or global ("The demo has reached today's limit").
    - It is followed by "Resets {time}". `resetsAt` is formatted per locale with `{ dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Bucharest" }` and labelled "Romania time". The time zone is explicit, so server and client render the same string.
  - A pre-stream 429 lands in the same state.
  - **Approved-version hint.** When the product has an approved version (`product.status === "approved"`, i.e. any version is approved, not only the latest), a short muted hint next to Regenerate reads "The approved version stays; a new draft will be created." It is linked to the button with `aria-describedby`. `GenerationView` takes a `hasApproved` prop for it.
- **`GenerationAlert`**: a destructive `Alert role="alert"` with the code's message, plus "Try again" only where `retry` is true. `cancelled` shows a neutral `role="status"` note: "Generation cancelled. Nothing was saved." `retrying` shows a warning Alert: "Fixing a formatting problem, one more try…".
- **`GenerationView`** (client, props only: state, quota, saved description, handlers). It composes the controls, alert and panel.
  - It holds one `sr-only` `aria-live="polite"` region with phase messages: generating, retrying, saved as version N, cancelled, and the error text. Fields are never announced per token.
  - The panel gets `aria-busy` while streaming.
  - `ProductGeneration` = hook + `GenerationView`. The styleguide renders `GenerationView` with fixed states, so no API is called.
- **Shown in the panel:** the `done` description if its version is newer than the server's `latestDescription`, otherwise the server's.

#### 5. Page (`src/app/[locale]/dashboard/products/[id]/page.tsx`)

- Same structure: Suspense, session check, uuid check, shop, `getProduct` (null → `notFound()`). `getGenerationQuota` runs in parallel.
- The back link reads `searchParams`, so it moves into its own small Suspense. Its fallback links to the plain list.
- Layout: `PageHeader` (name, SKU, badge), then a grid. It is stacked below `xl` and becomes `xl:grid-cols-[20rem_minmax(0,1fr)]` from `xl`. At 1024 px, next to the 256 px sidebar, two columns would squeeze the panel; at 1280 it's two columns.
- The `Products.detailComingSoon` message is removed. The Suspense fallback grows into a two-card skeleton.

#### 6. List freshness after `done`

- Confirmed in the bundled docs:
  - The list page reads `headers()` and has no `use cache`, so there's no server cache to revalidate.
  - The Client Cache doesn't keep dynamic pages (`staleTimes.dynamic` defaults to 0, glossary: "Pages are not cached by default").
  - `router.refresh()` clears the current route.
- So the back link, a push navigation, always shows fresh statuses, and no `revalidatePath` is needed.
- **Known limit:** the browser's Back button reuses the cached payload by design (staleTimes: "doesn't change back/forward caching"). A list reached that way can show the old status until the next navigation. I'll check this during your manual run. Calling `revalidatePath` from the route handler wouldn't clear the browser cache (it's server-only there), so I'd treat it as a follow-up and not patch it in 4b.

#### 7. Messages (RO + EN, same keys)

- A new `ProductPage` namespace: the field labels, counts, version line, empty state, controls, quota reasons, reset line, live-region phases, retry/cancel notices, the approved-version hint, the "CSV description" summary, and the meta labels.
- Error text reuses `ApiErrors`. `Products.detailComingSoon` is removed.

#### 8. Styleguide

A new "Product page" section showing:
- `ProductInfo` with sample data, plus one entry with a broken image
- `GenerationView` in each state:
  - empty (no version)
  - saved version, with one field over its limit
  - an approved version, with the "approved version stays" hint next to Regenerate
  - streaming, with the title done and the short description active
  - retrying
  - done
  - cancelled
  - quota reached, user scope
  - quota reached, global scope
  - one entry per error code (spend_limit, rate_limited, overloaded, api_error, network, refusal, invalid_output, max_tokens, unavailable, not_found, unauthorized)

Static sample states only; the buttons do nothing.

### Tests (written first, run red)

**Unit (`npm test`)**
- `src/lib/generation-state.test.ts`:
  - `start` → streaming; deltas build the partial; `activeField` and `fieldProgress` move title → … → meta.
  - `retrying` clears the fields and sets phase `retrying`; later deltas keep the phase until the end.
  - `done` → description and remaining; `started` sets remaining.
  - An `error` event for each `GenerationErrorCode` → `error { code }`.
  - `cancelled`; events after a terminal phase are ignored; a new `start` from done/error/cancelled resets.
- `src/lib/generation-client.test.ts` (fake `fetch` plus `ReadableStream`, real `encodeEvent`, run through the reducer):
  - normal run → done
  - retry run → done
  - cancel mid-stream (abort after the first delta) → cancelled, no further dispatches
  - abort before the response → cancelled
  - each `error` event → error with its code
  - pre-stream 429 `quota_user` / `quota_global` → `quotaBlock` with `resetsAt`
  - 404 → not_found; 401 → unauthorized; 500 → unavailable
  - fetch rejects → network
  - the body ends without a terminal event → network
  - a malformed event → unavailable
  - events split across chunks, including a multi-byte "ș" split between two chunks (`TextDecoder` stream mode)
  - the request is a POST to the right URL with the signal
- `src/lib/generation-ui.test.ts`:
  - the retry flag per code (no retry for spend_limit, quota_*, refusal, unavailable)
  - every code has a message key
  - `effectiveQuota` (min of the two values, the 429 scope wins, 0 → blocked)
- `src/lib/description-limits.test.ts`:
  - at, under and over each limit, with trimmed whitespace and Romanian diacritics
  - bullets 2/3/6/7
  - the limits match `descriptionOutputSchema` (parse a string of limit and limit + 1 characters)
- `src/lib/description-text.test.ts`: block tags → line breaks, nested inline tags, an unclosed tag mid-stream, entities, plain text unchanged, empty input.
- `src/lib/product-list-params.test.ts` (added cases):
  - `productDetailHref` keeps q/status/page/sort and leaves defaults out
  - `productListHref` round-trips from parsed detail search params
  - junk params are dropped

**DB (`npm run test:db`), `products.db.test.ts`**
- New `getProduct` cases:
  - full detail fields
  - `latestDescription` null without versions
  - latest version wins:
    - v1 approved + v2 draft → v2
    - v1 draft + v2 approved → v2
    - v2 approved + v3 draft → v3
  - another shop's descriptions are never attached
  - `longDescription` comes back sanitized (a fixture row with `<script>` and an `onclick` attribute)
- The two null cases are kept.

**Existing tests that change on purpose**
- `products.db.test.ts`, "returns the shop's own product with its status": the `toEqual` expectation grows to the new `ProductDetail` shape (new fields plus `latestDescription`). The assertion's intent, own product plus status, is unchanged.
- No other existing test changes. `messages.test.ts` picks up the new keys automatically. The `description-output.ts` limit values are unchanged.

### Files

- New:
  - `src/lib/{generation-state,generation-client,generation-ui,description-limits,description-text}.ts` (+ tests)
  - `src/components/products/{use-description-stream.ts,product-info,description-panel,char-count,generation-controls,generation-alert,generation-view,product-generation}.tsx`
- Changed:
  - `src/server/services/products.ts` (+ db test)
  - `src/lib/product-list-params.ts` (+ test)
  - `src/lib/description-stream.ts` (export `FIELD_ORDER`)
  - `src/lib/description-output.ts` (constants)
  - `product-table.tsx` / `product-cards.tsx` (params prop) and `products/page.tsx` (passes them)
  - `products/[id]/page.tsx`
  - `src/app/globals.css` (caret keyframe)
  - `messages/{ro,en}.json`
  - styleguide `page.tsx`, plus a new `src/components/dev/generation-demos.tsx` (changed during implementation: the generation states got their own demo file instead of `styleguide-demos.tsx`)
- Docs:
  - `docs/plans/task-4-product-page.md` (this plan)
  - `docs/phase-1.md`: mark 4b done
  - CLAUDE.md: one line under "Generation and usage limits" about the client-side pieces (`generation-state` / `generation-client` and the hook)

No new dependencies, no migration, no server API changes.

### Steps

0. This plan goes into `docs/plans/task-4-product-page.md`.
1. Pure units: write the tests, run them red, implement, run them green.
2. `getProduct` DB tests, red, then the service, green.
3. Hook, components, page, messages.
4. Styleguide states. Then `npm run screenshots` on the styleguide and on a real product page (375/768/1280, light and dark); I'll fix what looks wrong.
5. `npm run typecheck && npm run lint && npm test && npm run test:db`, then `npm run build`.

### Verification

- All commands green.
- Screenshots: `npm run screenshots -- /ro/dev/styleguide /en/dev/styleguide "/ro/dashboard/products/<id>?status=draft&page=2"` with `SCREENSHOT_STORAGE_STATE=.auth/session.json`.
- Your manual run with your local key:
  1. Open a product from a filtered list.
  2. Generate, watch the fields stream with the per-field indicator, and see the toast, the new version, and the counter going down.
  3. Use the back link: the list keeps its filters and shows the new status.
  4. Cancel mid-stream: a note appears and no new version is saved.
  5. Set `GENERATION_DAILY_LIMIT_PER_USER=0`: the button is disabled, with the reason and the reset time.
  6. Also check browser Back (see §6).
- No Chrome or browser tools from me.

### Follow-ups (not in 4b)

- Browser-Back freshness of the list, if your manual check shows it's stale.
- The quota button re-enables only after a reload once midnight passes.
- Approve/edit actions on the description panel (next task).
