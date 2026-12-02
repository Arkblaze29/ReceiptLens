# Task 01: Claude Code's response to the Codex second-round review

**Date:** 2 Dec 2026 · **Review:** `review/task-01-codex-2.md` (verdict: FIX FIRST on new S2) · **Reviewed commit:** `2719db0`. The fixes below are uncommitted.

## Verdicts

| ID | Verdict | Summary |
|---|---|---|
| S1, N1 (round 1) | RESOLVED per Codex | No action |
| S2 (new) | **Accepted**: fixed | `PARSER_ERRORS` is now a `Map`; 8 fallback regressions added |

## S2: Accepted

- **The defect was real.** `PARSER_ERRORS` was a plain object, so `PARSER_ERRORS["constructor"]` returned `Object.prototype.constructor` (a function, so truthy). The handler then called `res.status(undefined)`, which throws inside the error handler instead of sending the fixed 500.
- **No test-only route, as Codex suggested.**
  - The error handler and its lookup table moved from `createApp` into `server/src/errors.ts`, as an exported `errorHandler` plus a constant `INTERNAL_ERROR_BODY`. `app.ts` now just calls `app.use(errorHandler)`.
  - This move didn't change behaviour: the existing 6 tests still passed afterwards, as did the 4 non-inherited cases below.
  - The new test `server/test/error-handler.test.ts` mounts the real `errorHandler` in a throwaway Express app, behind a single route that throws a chosen error.
- **Proved the defect first.** With the plain-object lookup still in place, `npx vitest run` showed:

  ```
  × type 'constructor' (inherited key) → exact fixed INTERNAL 500 JSON
  × type 'toString' (inherited key) → exact fixed INTERNAL 500 JSON
  × type '__proto__' (inherited key) → exact fixed INTERNAL 500 JSON
  × type 'hasOwnProperty' (inherited key) → exact fixed INTERNAL 500 JSON
  Test Files  1 failed | 2 passed (3)
  Tests  4 failed | 10 passed (14)
  ```

- **Fix:** `PARSER_ERRORS` is now a `Map`, looked up with `.get(err.type)`, so only the eight listed keys ever match. Codex offered a `Map` as one option. I chose it over `Object.hasOwn` because the table then can't be misread through any future lookup style.
- **What the regressions assert.** There are 8 cases:
  - a plain `Error`;
  - an unknown type string;
  - the inherited keys `constructor`, `toString`, `__proto__` and `hasOwnProperty`;
  - the server-side `stream.not.readable`;
  - a thrown non-`Error` string.

  Each must give status 500, a JSON content type, and a body exactly equal to `INTERNAL_ERROR_BODY` (`{"error":{"code":"INTERNAL","message":"Something went wrong on the server."}}`), with the fictional detail string absent from the response. `console.error` is muted in these tests to keep the output clean.
- **Note:** this also covers now the generic-500 regression I'd deferred to Task 4 in round 1. Task 4's route-level case stays in the plan because it tests the scan route's own error path.

## Verification (after the fix)

| Check | Result |
|---|---|
| `npm test` (root) | `Test Files 3 passed (3)`, `Tests 14 passed (14)` |
| `npm run build` (client + server) | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm --prefix server run typecheck` | exit 0 |
| Live dev server `GET /api/health` | `{"ok":true,"model":"gemini-3.5-flash-lite"}` |
| Live dev server, charset-1 POST to `/api/nope` | `{"error":{"code":"UNSUPPORTED_ENCODING","message":"Request body must be UTF-8 JSON."}}` (S1 behaviour preserved) |

**Files changed:**
- `server/src/errors.ts`: the handler and table moved here; the table is now a `Map`; `INTERNAL_ERROR_BODY` added.
- `server/src/app.ts`: now uses the exported `errorHandler`.
- `server/test/error-handler.test.ts`: new.

No dependencies were changed. Nothing has been committed or pushed. Task 02 has not been started.
