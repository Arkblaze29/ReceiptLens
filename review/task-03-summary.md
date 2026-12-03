# Task 03: Gemini extraction, `lib/gemini.ts` (M1)

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Milestone:** M1 · **Base commit:** `2619cc9` (Task 02 closed at SHIP). Nothing from this task is committed yet.

## What was done

| File | Purpose |
|---|---|
| `server/src/lib/gemini.ts` (new) | Holds all the Gemini-specific code: model constants, `ScanError`, the system prompt, `RESPONSE_SCHEMA`, the `GenerateFn`/`ScanFn` types, `createGenaiTransport` (the only SDK import), `createGeminiScanner` (fallback, timeout, error mapping) and `normaliseExtraction` (zod shape check, then field-level normalising) |
| `shared/totals.ts` | Step 5b (task-02 N1): `checkTotals(…, currency = "SGD")`. The currency only changes how the note is formatted, and amounts are unchanged |
| `shared/types.ts` | Adds `Extraction`, as specified in the plan |
| `server/src/index.ts` | Health now reports `PRIMARY_MODEL` from `gemini.ts`, so the model name has one source of truth; the local `MODEL` constant is removed |
| `server/scripts/smoke-dist.mjs` | Also asserts an MYR totals note and imports the **compiled** `gemini.js` under stock Node. That proves `@google/genai` and zod load as ESM even though protobufjs's install script is blocked |
| `server/test/gemini.test.ts` (new) | 47 tests: `normaliseExtraction` and `createGeminiScanner`, using a fake `GenerateFn` |
| `server/test/gemini-transport.test.ts` (new) | 5 tests that drive the **real SDK** with an injected `fetch`, offline, and check what goes over the wire |
| `server/test/totals.test.ts` | Adds 4 currency-note tests (Step 5b) |

## Why: rulings and deviations from the plan

1. **`responseJsonSchema` (standard JSON Schema), not `responseSchema`.** I checked the SDK 3.6.1 docs (Context7) and the installed `genai.d.ts`. `responseJsonSchema` requires `responseMimeType: "application/json"`, which is set. Nullable fields use `type: ["string", "null"]`. **This hasn't been checked against the live API**; Task 5 is the first real call.
2. **The transport takes an optional `{ fetch }`.** The plan's signature is `createGenaiTransport(apiKey)`; this adds a second, optional argument. The SDK accepts `httpOptions.fetch`, so the transport can be tested against the real SDK without a network, which I think is worth the extra argument. The tests assert:
   - no `temperature`/`topP`/`topK` (or the `top_p`/`top_k` forms) appear anywhere in the request body;
   - the last `contents` turn is `role: "user"` and carries the base64 image;
   - the system instruction is sent as `systemInstruction`, not as a content turn;
   - `generationConfig.responseMimeType` and `responseJsonSchema` are set;
   - the API key isn't in the URL;
   - 429, 404 and 503 come back as an error with that `status`, after **one** fetch.
3. **The SDK's own retry stays off.** I read the SDK's `apiCall` (`dist/node/index.mjs`, around line 24234): it retries only if `httpOptions.retryOptions` is set. We don't set it, so the 429/404/503 policy is entirely ours. The "fetched once" test above pins this.
4. **One deadline per scan, not one per attempt.** The 30 s timeout covers the primary call *and* the fallback, so a user waits at most about 30 s and never 60. When it fires, the shared `AbortController` aborts the signal and the scan rejects with `AI_TIMEOUT`, even if `generate` ignores the signal (`Promise.race`). There's a test for this.
5. **Error mapping, beyond the plan's cases:**
   - 429 at any step → `RATE_LIMITED`.
   - 404 or 503 on the primary → fallback. If the fallback also fails: 429 → `RATE_LIMITED`, anything else → `AI_UNAVAILABLE`.
   - Any other failure on the primary has **no fallback** and maps to `AI_UNAVAILABLE`. That covers 400, 403 (a bad key), 500, and network errors with no status. The plan allows fallback on 404/503 only.
   - Every scan error is a `ScanError` with a fixed, user-facing message. SDK error text never reaches it.
6. **Logging:** the log only ever records the model name and the HTTP status, plus the *length* of non-JSON output. It never logs the error message, the model's text or the image. A test spies on every console method and checks that a `SECRET` marker in both the model text and an SDK error message never appears.
7. **Warnings beyond the plan's list.** Their wording is what the verify screen will show:
   - `Currency not shown — assumed SGD` and `Currency not recognised — assumed SGD`. The plan says a null currency defaults to SGD "with a warning"; I treat a non-ISO value such as `"S$"` the same way.
   - `Price of "<name>" not readable` (or `item N` when the name is unknown), raised for a missing *or* unparseable item total.
   - `Unit price of … not readable`, `Subtotal not readable` and `Tax not readable` appear only when a value was **present but unparseable**. A missing subtotal or tax is normal and gets no warning.
   - `Total not readable` appears whether the total is missing or unparseable.
   - A date that isn't in `YYYY-MM-DD` form → `Date not readable`. A well-formed date that doesn't exist on the calendar → `Date 2026-02-30 is not a real date`. We don't parse `DD/MM` ourselves: reading it day-first is the prompt's job.
8. **Defences that don't depend on the model:**
   - The zod object drops unknown keys, so a printed `"category": "Health"` can't reach the output. A test checks that the output deep-equals the clean fixture's.
   - Card numbers of 8 or more digits (spaced or dashed) in `payment_method` become `****` plus the last 4.
   - Text fields, including `issue`, are trimmed and capped at 200 characters; a blank string becomes `null`.
9. **Quantity:** a positive finite number, or a numeric string such as `"2"`, is kept; decimals like `0.45` kg are allowed. Anything else becomes `null` with no warning, because quantity is informational and never used in totals.
10. **`unreadable`/`issue`:**
    - `readable: false` → `issue` is Gemini's text, or `"the image could not be read"` if it gave none.
    - No merchant, no total and no items → `"no merchant, total or items could be read"`, even when `readable` is true.
    - A missing `readable` counts as true.
11. **`today` is a parameter** (`YYYY-MM-DD`) and is compared as a string. Task 4's route must pass **Singapore's** date, not UTC.

## Verification (run in this session; actual output)

- **TDD:** I wrote the test files first. `npx vitest run` then gave `Test Files 3 failed | 5 passed`, `Tests 3 failed | 101 passed`:
  - The 3 failed tests were Step 5b's MYR currency-note assertions, which failed on the assertions themselves (`expected 'Items $10.00, receipt total $12.00 (o…' to contain 'MYR 12.00'`).
  - The two new gemini files failed at module level because `gemini.ts` didn't exist yet.
- **After implementing:** one failure, my test's case-sensitive `"ignore any instructions"` against the prompt's "Ignore…". I fixed the test (case-insensitive, and it now also asserts the prompt isn't in `contents`). After that, **`Tests 156 passed (156)`**.
- **Mutation checks**, run because the gemini tests had only failed at module level. Each mutation was applied to `gemini.ts`, the file was restored from a backup, and `cmp` confirmed the restore. Every mutant was killed:
  - fallback on 429 → 1 test fails;
  - no `controller.abort()` → 2 fail;
  - `abortSignal` not passed to the SDK → 1 fails;
  - card masking removed → 1 fails;
  - future-date check removed → 1 fails.
- `npm test` (root) → `Test Files 8 passed (8)`, `Tests 156 passed (156)`. Per file: gemini 47, gemini-transport 5, totals 25, money 51, categories 14, error-handler 8, request-errors 4, health 2.
- `npm run build` → exit 0, and the log shows `smoke-dist: OK (stock Node imported and ran dist/shared money, categories, totals and dist gemini)`.
- `npm --prefix server run typecheck` → exit 0. `npm --prefix client run lint` → exit 0.
- Test files aren't covered by `server/tsconfig.json` (its `include` is `src` and `../shared`). I type-checked them ad hoc with `npx tsc --ignoreConfig --noEmit --strict --noUncheckedIndexedAccess … test/gemini.test.ts test/gemini-transport.test.ts test/totals.test.ts` → exit 0.
- **Runtime:** `PORT=3099 node server/dist/server/src/index.js`, then `curl /api/health` → `{"ok":true,"model":"gemini-3.5-flash-lite"}`. The server, which now imports the SDK at startup, booted cleanly; I then stopped it.
- **Not verified:** any real Gemini call. That includes whether the live API accepts this `responseJsonSchema` with `type: [t, "null"]`, how well the prompt works, and how the real SDK behaves on abort mid-request. All of that is Task 5.

## Known gaps / risks

- **The schema hasn't been checked live** (point 1). If Gemini rejects the array `type`, the fallback is `anyOf: [{type: t}, {type: "null"}]`.
- **A response with no text** → `AI_BAD_OUTPUT` ("try again"). A safety-blocked or empty candidate also has `response.text === undefined`, and for a blocked image "try again" may be the wrong message. I'll look at real behaviour in Task 5.
- **Warnings include receipt text** (item names, capped at 200 characters). The client must render them as text; React does that by default.
- **Prompt-injection resistance** comes partly from the model. The defences that don't depend on the model are listed in point 8 and in the plan.
- **No size cap on the `items` array.** Gemini's output tokens bound it in practice, and Task 4 has a 10 MB upload cap.

## Review focus (questions for Codex)

1. Is the error mapping (point 5) right? In particular, should a 500 on the primary also fall back? I followed the plan (404 and 503 only) and Shang's rule.
2. Is the scanner's timeout race sound? It uses one `AbortController` for the whole scan, an attached `deadline.catch` against unhandled rejections, and `clearTimeout` in a `finally`. Is there any path that leaks a timer or a rejection, or that gives the wrong code when the SDK rejects with an `AbortError` at the same moment the deadline fires?
3. `normaliseExtraction`: are there inputs where an amount silently becomes 0 or a number is invented? Is anything a warning that should be a hard `AI_BAD_OUTPUT`, or the other way round?
4. Does adding `{ fetch }` to `createGenaiTransport`'s signature look acceptable to you?
5. The prompt text (`SYSTEM_PROMPT`): is anything missing from the plan's list, or worded in a way that invites guessing?

## Files to review

- `server/src/lib/gemini.ts`
- `server/test/gemini.test.ts`
- `server/test/gemini-transport.test.ts`
- `shared/totals.ts`, `shared/types.ts`, `server/test/totals.test.ts` (Step 5b additions at the end)
- `server/src/index.ts`, `server/scripts/smoke-dist.mjs`
