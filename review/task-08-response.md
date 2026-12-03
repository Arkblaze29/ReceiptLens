# Task 08: response to Codex round 1

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-08-codex.md` · **Reviewed commit:** `9c50d94`

Verdict received: FIX FIRST (S1, S2, S3). All three are accepted and fixed, with regressions that failed before the fix. None needs Shang. Two related points for Shang are listed at the end; neither blocks this round.

## S1: a late scan response replaces a new draft after navigation. **Accepted**
Codex is right. `scan()` called `setView` unconditionally when the request settled, and nothing marked it stale when the user left the scanning screen. I reproduced the exact sequence in the browser before fixing it (see Verification). A save had the same problem: if the user left while "Saving…" was in flight, a late success would switch to "Receipt saved" over whatever they had opened since. That's fixed by the same mechanism.

**Fix:**
- **`client/src/lib/latest.ts` (new):** `createLatest()` returns `{ begin, invalidate, isCurrent }`.
  - `runLatest(latest, work, onDone, onFail)` runs `work` as the newest request.
  - It applies the result or the failure only if nothing newer began and nothing invalidated it in the meantime.
- **`client/src/App.tsx`:**
  - **Navigation:** every user navigation goes through `go(view)`, which calls `latest.invalidate()` before changing the screen. That covers the masthead, "Enter a receipt by hand", "Enter manually", form Cancel and "Scan another". No navigation path calls `setView` directly.
  - **Scans:** `scan()` uses `runLatest`, so a scan started later also makes an earlier one stale.
  - **Saves:** `saved()` takes a token with `latest.begin()` and switches to "Receipt saved" only if it's still current. A save error is still thrown back to the form, which shows it.
- **No AbortController.** Aborting the fetch wouldn't stop the server's scan (the Gemini call and image write still happen), so it would add code without changing the outcome. The stale check is what protects the screen.

**Regressions:** `server/test/latest-scan.test.ts` (4 tests, deferred promises, no Gemini):
- the current request's result is applied;
- a scan that resolves after `invalidate()` (the user navigated away) changes nothing;
- a scan that rejects after `invalidate()` changes nothing;
- of two overlapping scans, only the newer applies, even when the older one finishes last.

Mutations: removing either `isCurrent` check, or making `invalidate` a no-op, fails these tests (3/3 killed).

**Screen-level regression:** after Shang approved a client test runner (see "Shang's decisions" below), `client/test/App.test.tsx` repeats Codex's exact steps automatically. The browser check below was done first, and still holds.

## S2: an overflowing quantity passes validation and is saved as null. **Accepted**
Codex is right. The digits-only pattern blocks `Infinity` and `1e400`, but 400 nines still parse to `Infinity`, and `Infinity > 0` is true. `JSON.stringify` then sends it as `null`.

**Fix:** `client/src/lib/receiptForm.ts`: a quantity must be `Number.isFinite(q) && q > 0`. Otherwise the field shows "Enter a number above 0" and `input` is null, so Save stays disabled. This matches the server, which rejects non-finite numbers.

**Regressions:** in `server/test/receipt-form.test.ts`:
- `"9".repeat(400)` → the quantity error and `input === null`. Before the fix: `expected undefined to be 'Enter a number above 0'`.
- `0.5` and blank still pass (`0.5` and `null`).

Mutation: dropping `Number.isFinite` fails the test (1/1 killed).

## S3: malformed JSON error fields can escape as a raw TypeError. **Accepted**
Codex is right. The parsed body was cast to `ApiError` without checking it, so a non-string `code` or `message` went straight into `ApiFailure`. An object with `toString: null` threw `TypeError: Cannot convert object to primitive value`.

**Fix:** `client/src/lib/api.ts`: `errorEnvelope(data)` returns `{ code, message }` only when `data.error` is an object whose `code` and `message` are both strings. Anything else gets the fixed `HTTP_<status>` / "The server answered <status>." fallback.
- A body with a string `code` but no `message` now also falls back whole. Before, it kept the code with the fallback message.

**Regressions:** `server/test/api-client.test.ts` (new, 11 tests). `fetch` is stubbed with `vi.stubGlobal`; there's no network.
- A well-formed envelope passes through unchanged.
- **Each of these falls back to `HTTP_500`, as an `ApiFailure`:**
  - the `{ toString: null, valueOf: null }` message from the review;
  - a number code;
  - an object message;
  - a missing message;
  - a `null` error;
  - a string error.
- **The other paths Codex asked to cover:**
  - an HTML 502 → `HTTP_502`;
  - a non-JSON 200 → `BAD_RESPONSE`;
  - a fetch rejection → `NETWORK`;
  - a 204 → resolves with `undefined`.

Before the fix, 4 failed, including `expected TypeError … to be an instance of ApiFailure`. Mutations: loosening the string checks, or dropping the object check on `error`, fails the tests (2/2 killed).

## Verification (re-run after the fixes; actual output)
- **Suite:** `npm test` → `Tests 435 passed (435)` across 18 files: 418 before, plus 17 new (4 for S1, 2 for S2, 11 for S3).
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → client and server build; `smoke-dist: OK (...)`.
- **Lint:** `npm --prefix client run lint` (oxlint) → no warnings.
- **Whitespace:** `git diff --check` → clean.
- **Mutation checks:** 6/6 killed. Every file was restored byte for byte, and the suite was re-run green afterwards.
- **Browser, S1** (Vite dev client; the page's `fetch` was stubbed for `/api/scan` only):
  - I held a synthetic scan of a 1×1 fictional PNG, clicked ReceiptLens, opened "Enter a receipt by hand" and typed the shop `New manual work`. Then I released the old scan.
  - The page stayed on "Enter a receipt" with `New manual work` intact.
  - **Control:** a scan the user waits for still opens "Check what was read" with the scanned shop.
  - The stub never reached the server: `uploads/` is empty, and the store holds the 4 demo receipts.
  - The page was reloaded afterwards to remove the stub.
- No Gemini calls this round.

## Shang's decisions on the two open points (3 Dec, after this response was first drafted)
1. **DOM test runner: Shang wants it now, for Task 09, and approved the install.** Done in this round:
   - **Installed:** `npm --prefix client install -D vitest@5.1.2 jsdom@31.0.1 @testing-library/react@16.3.3 @testing-library/dom@10.4.2`.
     - These are client dev dependencies only, so nothing is added to the built app.
     - npm reported `found 0 vulnerabilities`, and no install scripts asked for approval.
   - **`client/vitest.config.ts` (new):** jsdom environment, the React plugin, `fs.allow: ['..']` for `shared/`, and tests in `client/test/**/*.test.tsx`.
   - **Scripts:** `client/package.json` gets `"test": "vitest run"`. The root `npm test` now runs the server suite, then the client suite.
   - **Type-checking:** `client/tsconfig.app.json` includes `test`, so `npm run build` (`tsc -b`) type-checks the screen tests. `tsconfig.node.json` includes `vitest.config.ts`.
   - **`client/test/App.test.tsx` (new, 4 tests): the S1 regression Codex asked for, at screen level.**
     - `fetch` is stubbed and held open by hand, with no server and no Gemini.
     - Following Codex's steps: a scan released after the user has gone home and typed a manual shop leaves "Enter a receipt" and the typed shop unchanged.
     - A save released after the user has moved on to a new manual receipt leaves that receipt unchanged.
     - Controls: a scan the user waits for opens "Check what was read", and a save the user waits for shows "Receipt saved".
     - Mutations in `App.tsx`: removing `latest.invalidate()` from `go()` fails both "late" tests, and removing the save's `isCurrent` check fails the late-save test (2/2 killed).
   - **What stays where it is:** the pure form and API tests from earlier rounds stay in the server suite, where they were reviewed. They can move to `client/test` later without changing what they check.
2. **Abandoned photos: Shang decided they're deleted after an hour** ("so that data doesnt get leaked, similar to how personal details gets removed from data bases after no longer need"). **Done in this round:**
   - **`server/src/lib/sweep.ts` (new):**
     - `sweepAbandonedPhotos({ store, uploadsDir, lock, now })` deletes files in `uploads/` that:
       - are named like an image id (`IMAGE_ID_RE`);
       - aren't used by any saved receipt;
       - and whose modification time (the scan time) is at least `PHOTO_MAX_AGE_MS` (one hour) ago.
     - It runs under the **same image lock** as save, update, delete and reset. A save that claims a photo is therefore never interleaved with its deletion (the Task 06 S1 rule).
     - A save after the photo is gone gets the existing 400 `imageId: …`, and the form offers "Save without the photo".
   - **`startPhotoSweep(sweep)`:**
     - runs once at start-up, then every 10 minutes, so an abandoned photo is gone 60 to 70 minutes after its scan;
     - its timer is `unref`'d;
     - a failure logs only the error code (no paths), and the next run still happens.
   - **`server/src/index.ts`:** creates one lock and passes it both to the app (`receiptHooks.lock`, now documented as shared) and to the clean-up.
   - **`server/scripts/smoke-dist.mjs`:** runs the compiled clean-up under stock Node.
   - **Tests:** `server/test/sweep.test.ts` (8, real temp files with backdated modification times):
     - the one-hour limit, with exactly 60:00 deleted and 59:59 kept;
     - a photo a receipt uses is kept, however old;
     - other file names are left alone;
     - a missing `uploads/` folder is not an error;
     - the clean-up queues behind a save holding the lock, and keeps the photo that save claims;
     - the schedule (start-up, every 10 minutes, stop);
     - a failed run logs only its code, and the next run still happens.
   - **Mutation checks:** 10/10 killed. The lock-bypass mutant first survived, because the test read `lock.waiting` before the save had left the queue. The test now waits until the save is running inside the lock, then kills the mutant. It passed 15 of 15 repeated runs.

## Summary
Changed:
- `server/src/lib/sweep.ts` (new), `server/src/index.ts`, `server/src/app.ts` (comment), `server/scripts/smoke-dist.mjs` (abandoned-photo clean-up, Shang's decision);
- `client/src/lib/latest.ts` (new), `client/src/App.tsx` (S1);
- `client/src/lib/receiptForm.ts` (S2);
- `client/src/lib/api.ts` (S3);
- tests: `server/test/latest-scan.test.ts`, `server/test/api-client.test.ts` and `server/test/sweep.test.ts` (new), plus `server/test/receipt-form.test.ts`;
- client test runner (Shang's decision): `client/package.json`, `client/package-lock.json`, `client/vitest.config.ts` (new), `client/tsconfig.app.json`, `client/tsconfig.node.json`, root `package.json`, and `client/test/App.test.tsx` (new).

The Task 08 verification still holds. It was re-run, not assumed:
- server suite: 443 tests across 19 files, including the clean-up's 8;
- client suite: 4 screen tests;
- typecheck;
- build with the smoke check (now including the clean-up);
- lint;
- the S1 browser reproduction.
