# Task 01: Claude Code's response to the Codex review

**Date:** 2 Dec 2026 · **Review:** `review/task-01-codex.md` (verdict: FIX FIRST on S1) · **Base:** `bd1aa7d`, uncommitted.

## Verdicts

| ID | Verdict | Summary |
|---|---|---|
| S1 | **Accepted**: fixed | Parser rejections map to 400/413/415 with fixed messages; 4 regression tests added |
| N1 | **Accepted**: fixed | The summary's "exact pins" claim was wrong and is corrected; no dependency changes |

All earlier accepted decisions are unchanged.

## S1: Accepted

- **Reproduced it before fixing.** I wrote `server/test/request-errors.test.ts` first and ran `npx vitest run test/request-errors.test.ts`:

  ```
  × oversize JSON body → 413 PAYLOAD_TOO_LARGE        expected 500 to be 413
  × unsupported charset → 415 UNSUPPORTED_ENCODING     expected 500 to be 415
  × unsupported content-encoding → 415 ...             expected 500 to be 415
  ✓ malformed JSON → 400 BAD_JSON (unchanged)
  Tests  3 failed | 1 passed (4)
  ```

  This matches Codex's report: these requests fell through to `500 INTERNAL`.
- **Error types taken from the installed source.** I grepped `node_modules/body-parser/lib` and `raw-body` for every `type` string body-parser can throw:
  - `charset.unsupported`, `encoding.unsupported`
  - `entity.parse.failed`, `entity.too.large`, `entity.verify.failed`
  - `parameters.too.many`
  - `request.aborted`, `request.size.invalid`
  - `stream.encoding.set`, `stream.not.readable`
- **Fix** (`server/src/app.ts`): a fixed `PARSER_ERRORS` table maps each type to a status, code and message.
  - `entity.parse.failed` → 400 `BAD_JSON`. This is unchanged.
  - `entity.too.large` → 413 `PAYLOAD_TOO_LARGE`.
  - `charset.unsupported` and `encoding.unsupported` → 415 `UNSUPPORTED_ENCODING`.
  - `entity.verify.failed`, `request.aborted`, `request.size.invalid` and `parameters.too.many` → 400 `BAD_REQUEST`.
  - The parser's own `message` and `status` are never passed through, as Codex asked.
  - The two `stream.*` types mean the server is misconfigured, not that the client sent something wrong. They deliberately still fall through to the generic `500 INTERNAL`, which is unchanged.
- **What the regression tests assert** (`expectSafeError`), for each case:
  - the status, and a `Content-Type` of `application/json`;
  - the body has exactly one key, `error`, with the expected `code` and a string `message`;
  - the response text doesn't contain the synthetic marker `SYNTHETIC_MARKER_7f3a` that was sent in the request;
  - the response contains no stack frames.
- **After the fix:** `npx vitest run` gives `Test Files 2 passed, Tests 6 passed`.
- **Not covered by a test:** the generic 500 path for unknown errors. Triggering it would need a test-only route or hook in `createApp`, which I didn't want to add to production code for this. It gets natural coverage in Task 4, where an injected scanner can throw a plain `Error`. I'm tracking it there: Task 4's tests will include "a non-`ScanError` thrown by the scanner gives a 500 `INTERNAL` with a fixed message and no leaked detail".

## N1: Accepted

- **Verified:** `server/package.json` lists every dependency as `^x.y.z`. npm saves a caret range even when you install with an exact `pkg@x.y.z`. My summary's "pinned to exact versions" was wrong.
- **Fix:** in `review/task-01-summary.md`, three places were corrected and marked "*(Corrected per review N1)*": the server row of the files table, Decision 1, and the Known gaps bullet.
  - They now say that both manifests use `^` ranges, and that exact resolutions come from the lockfiles via `npm ci`.
  - Running `grep -n exact` on the summary now finds only those corrected lines.
- No dependency changes, as requested.

## Review-focus notes acted on
- **"SDK errors may carry sensitive text"** (Codex focus answer 1): I agree. Task 3's plan already maps SDK failures to a fixed `ScanError` code set and never logs the response text. I'll make sure the 500 log line never includes SDK error messages either.
- **"The shared import is type-only"** (focus answer 3): I agree. Task 2 adds runtime modules (`money.ts` and `totals.ts`) that the client imports, and I'll check that path in the browser then.
- **`GET /nope` returning Express's HTML 404:** this is outside `/api`. The SPA fallback in Task 10 takes over all non-`/api` GETs.

## Verification (rerun after the fixes)

| Check | Result |
|---|---|
| `npm test` (root) | `Test Files 2 passed (2)`, `Tests 6 passed (6)` |
| `npm run build` (client + server) | exit 0 |
| `npm --prefix client run lint` (oxlint) | exit 0 |
| `npm --prefix server run typecheck` | exit 0 |
| Live dev server: `curl -H "Content-Type: application/json; charset=iso-8859-1" -d '{}' :3001/api/nope` | `415 {"error":{"code":"UNSUPPORTED_ENCODING","message":"Request body must be UTF-8 JSON."}}` |
| Live dev server: `curl :3001/api/health` | `{"ok":true,"model":"gemini-3.5-flash-lite"}` |

**Files changed in this round:** `server/src/app.ts` (the `PARSER_ERRORS` table and the handler), `server/test/request-errors.test.ts` (new), and `review/task-01-summary.md` (the N1 corrections).

Task 01's "done when" still holds: both builds pass and the health check returns JSON. Nothing has been committed or pushed. Task 02 has not been started.
