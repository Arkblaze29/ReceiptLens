# Task 10 — response to Codex round 1

**Date:** 4 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-10-codex.md` (FIX FIRST, at `39c0bc1`)

All four findings were checked against the code before any change, and all four are **Accepted**. No finding needs a decision from Shang: none changes the stack, the data model or the milestone order. Shang's decisions are unchanged: the opt-in debug endpoint, `autoDeployTrigger: commit`, the Blueprint, and the move to Oregon. No Gemini call and no request to the live site were made in this round.

## S1 — Static directories return Express's HTML redirect page: **Accepted**

**Confirmed in code:** `express.static` kept its default `redirect: true`, so a real build folder (`/assets`) got serve-static's own 301 page before our handlers could act.

**Fix (`server/src/app.ts`):** `redirect: false`. A folder request now follows the normal rules: `/assets` has no dot in its last segment, so it gets the app page, like any page path.

**Regression (`server/test/static.test.ts`):** GET and HEAD for `/assets`, `/assets?x=1` and `/%61ssets`. Each must be a 200 with the app page, `text/html` and no `Location` header.
- It failed before the fix: 1 of 3 new tests failing at that point.
- Mutant `redirect: true` → the test fails.

## S2 — Static and fallback failures keep file headers, and client preconditions become 500: **Accepted**

**Confirmed in code:**
- With serve-static's default `fallthrough: true`, a 412 or 416 is passed on as a plain `next()`. The headers it already staged (type, one-year cache, `Content-Range`, `ETag`) stay. `res.json` keeps an existing Content-Type, so the JSON 404 was labelled as JavaScript.
- The page fallback's `sendFile` error went to the error handler as an unknown error, so it became a 500.

**Fix (`server/src/app.ts`):**
- One `fileFailure` helper for both paths:
  - if headers already went out, it hands the error on, so there's no second response (same rule as before);
  - otherwise it removes the staged file headers;
  - it maps 412 to `PRECONDITION_FAILED` and 416 to `RANGE_NOT_SATISFIABLE`.
- For any other 4xx (missing file, folder, dotfile, refused path):
  - the static step falls through to the page rule, as before;
  - the page fallback answers the JSON 404.
- Errors of 500 and above still go to the error handler.
- Static serving now uses `fallthrough: false`, so these errors arrive with their status. Non-GET/HEAD requests skip serve-static, which would otherwise answer its own bare 405, so `POST /` is still the JSON 404.

**Regressions (`server/test/static.test.ts`):**
- An unsatisfiable `Range` and a failed `If-Match` on an asset, on `/` and on `/dashboard`, with GET and HEAD:
  - the status must be 416 or 412, with `application/json`;
  - there must be no `Content-Range`, `Accept-Ranges` or `Last-Modified`, no `immutable` cache, and not the file's own ETag;
  - Express's own weak ETag for the JSON body is allowed.
- A control: a valid range still gets a 206 with the right bytes.
- Both failed before the fix. Mutant "don't remove the staged headers" → 2 tests fail.

**Real socket, compiled build** (`npm start` on the real `client/dist`, local only):

| Request | Result |
|---|---|
| `/assets` | 200 page |
| `HEAD /%61ssets` | 200 page |
| asset `Range: bytes=0-9` | 206 |
| asset / `/` with a bad range | 416 JSON, no `Content-Range`, no long cache |
| asset / `/dashboard` with a failed `If-Match` | 412 JSON |
| `POST /` | JSON 404 |
| `/assets/gone.js` | JSON 404 |

**Focus answer 1:** Codex noted that NOTES implied every encoded or dot-segment path is refused. The NOTES decision now says exactly what happens:
- a last segment with a dot gets a JSON 404;
- dotfiles and paths leaving the build folder are never served;
- other odd paths such as `/.secret/route`, `/%2eenv` and malformed escapes get the app page, and no file is disclosed.

I kept that behaviour: those paths only ever return `index.html`.

## S3 — Diagnostic decoding can replace the SDK error, and accepts any code-shaped string: **Accepted**

**Confirmed in code:**
- `String(d["@type"])` on parsed JSON throws for `{"toString":null}`. Only `JSON.parse` was inside the try, so `logFailure` threw inside `call()`. The original error was lost: a 429 became `AI_UNAVAILABLE`, and the 503 fallback was skipped.
- The upper-case pattern also let any code-shaped text through.

**Fix (`server/src/lib/gemini.ts`, `googleReason`):**
- The whole decoder is inside a try/catch and returns `undefined` on any failure.
- Fields are read as own properties only (`Object.hasOwn`), with no coercion.
- The ErrorInfo entry must have exactly `@type: "type.googleapis.com/google.rpc.ErrorInfo"`.
- Only names from Google's fixed lists are returned:
  - the 17 `google.rpc.Code` names (googleapis `google/rpc/code.proto`);
  - the `google.api.ErrorReason` names (googleapis `google/api/error_reason.proto`).
  - Both lists were read on 4 Dec. `ERROR_REASON_UNSPECIFIED` is left out.
- Anything else is dropped. The log still never holds Google's message or metadata.

**Regressions (`server/test/gemini.test.ts`):**
- A hostile body (`@type` is `{toString:null}`, a number, or `null`) behind a **429** still maps to `RATE_LIMITED`.
- Behind a **503**, the fallback still runs: 2 calls, the second to `FALLBACK_MODEL`.
- The `googleReason` table:
  - a real ErrorInfo gives `FAILED_PRECONDITION/LOCATION_POLICY_VIOLATED`;
  - `FICTIONAL_RECEIPT_CONTENT` / `FICTIONAL_SECRET_TOKEN` give nothing;
  - a real reason under `not-google.ErrorInfo` or `…ErrorInfoX` gives only the status;
  - the inherited names `toString` and `constructor` give nothing;
  - a non-array `details` gives only the status.
- All three failed before the fix, matching Codex's reproduction (`AI_UNAVAILABLE` instead of `RATE_LIMITED`; the fictional codes were returned).
- Mutants:
  - a suffix type match → 1 test fails;
  - a regex instead of the status list → 2 tests fail.
- The round-1 test, the exact log line `(status 400, INVALID_ARGUMENT/API_KEY_INVALID)`, still passes, so the diagnostic that found the live problem is kept.

**Observation, not inference:** the live log line `(status 400, FAILED_PRECONDITION)` would be logged the same way by the new decoder. `FAILED_PRECONDITION` is on the list, and no ErrorInfo reason was present.

## S4 — The deployment recipe recreates the old region and proxy setting: **Accepted**

**Confirmed:** NOTES "Deploying on Render" still said Singapore and `TRUST_PROXY_HOPS=1`, contrary to `render.yaml`.

**Fix (docs and comments only; no redeploy, no live request):**
- **`NOTES.md`, "Deploying on Render":**
  - the service is `receiptlens-us` in Oregon, with its URL;
  - it says not to use Singapore and why;
  - `TRUST_PROXY_HOPS=3`, noting that the code's default of 1 is wrong on Render.
  - The address check now applies to any new service or region. Step 4 now covers both directions: raise the count on a `10.x` address, lower it on a forged one.
  - The Singapore result is labelled historical, and the Oregon result is added: the same chain, a laptop-only check, and the phone comparison done on Singapore only.
- **`review/task-10-summary.md`:**
  - the top status is no longer "pending";
  - the first commit's Singapore and 1-hop description is labelled as the starting point, with a pointer to the live results.
- **`render.yaml`:** the hop comment now says it was measured on both regions (it said "to be re-checked on Oregon"). The location cause stays marked as inferred.
- **`server/.env.example`:** says 1 is for local runs and Render uses 3.

**Kept separate:** recorded observations (log lines, scan results, measured chains, and Shang's reported phone run) and the inference (Google's location check as the cause of `FAILED_PRECONDITION`).

## Verification (re-run after all fixes, 4 Dec)

| Check | Result |
|---|---|
| `npm test` | server **22 files / 514 tests** pass (507 + 7 new); client **3 files / 30 tests** pass |
| `npm --prefix server run typecheck` | exit 0 |
| `npm run build` | client and server build; `smoke-dist: OK` (stock Node serves a client page and an API JSON 404 over a socket) |
| `npm --prefix client run lint` | exit 0 |
| `git diff --check` | clean |
| Real-socket probes of the compiled build (table above) | as expected |
| Mutants (S1 ×1, S2 ×1, S3 ×2) | all killed; the code was restored and the suite re-run green |

**Not re-verified:** the live site. These fixes change static error edge cases and the diagnostic log, not scanning or the deploy settings, so the recorded live results still describe the deployed behaviour for normal requests. Pushing this commit will redeploy Oregon (`autoDeployTrigger: commit`) and reset the demo data. A health check after that deploy would confirm it came up, but only with Shang's go-ahead.

## Summary

- **S1–S4 are all Accepted and fixed**, with 7 new tests and 4 killed mutants.
- **Files changed:**
  - `server/src/app.ts`, `server/src/lib/gemini.ts`;
  - `server/test/static.test.ts`, `server/test/gemini.test.ts`;
  - `NOTES.md` (deploy recipe, static decision, 2 bug entries), `review/task-10-summary.md`, `render.yaml` (comment only), `server/.env.example` (comment only).
- **Decisions for Shang:** none.
- **Verification:** re-run as shown above, not assumed.
