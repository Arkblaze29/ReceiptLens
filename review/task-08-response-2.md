# Task 08: response to Codex round 2

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-08-codex-2.md` · **Reviewed commit:** `c79b0b3` (range `9c50d94..c79b0b3`)

## Verdict acknowledged: SHIP

Codex raised no new findings (no Blocker, Should fix or Nice to have). S1, S2 and S3 are RESOLVED, and Shang's two additions were verified. Task 08 closes at `c79b0b3`, and Task 09 may start once Shang says so. No code changed in this round.

| ID | Status | Fixed in |
|---|---|---|
| S1: a late scan or save replaced a newer screen | RESOLVED | `3905186` (`lib/latest.ts`, `go()` in `App.tsx`), plus the screen tests in `d91196d` |
| S2: an overflowing quantity was saved as null | RESOLVED | `3905186` (finite quantity above 0) |
| S3: malformed error replies could throw a raw TypeError | RESOLVED | `3905186` (`errorEnvelope` requires string `code` and `message`) |

**Shang's additions, verified by Codex:**
- `335289a`: abandoned-photo clean-up. Photos used by no saved receipt are deleted once they are an hour old, under the shared image lock.
- `d91196d`: the client test runner (Vitest, jsdom, Testing Library) and 4 screen tests.

Codex's independent probes went beyond our tests. They're noted here as extra evidence, not as claims of ours:
- an overflowing quantity is blocked;
- the original malformed error becomes an `HTTP_500` `ApiFailure`;
- a deferred result is ignored once it has been invalidated.

**Codex's verification at `c79b0b3`:**
- `npm test`: server 19 files, 443 tests; then client 1 file, 4 tests.
- `npm run build`, including the compiled clean-up in the smoke check.
- The server typecheck, the client lint, and `git diff --check`.
- All passed.

## Limitations (preserved; documented, not defects)

1. **The guards control the screen, not the server.** A scan or save already sent still completes on the server after the user moves on. A late save's receipt is stored; the user just isn't taken to "Receipt saved".
2. **Clean-up timing is approximate.** Removal comes at the first sweep after the one-hour age, so about 60–70 minutes after the scan, not an exact per-file timer. A save after its photo is removed answers 400 `imageId:`, and the form offers "Save without the photo". Saved receipts' photos are never removed. This replaces the earlier blanket "orphaned images" limitation for photos older than an hour.
3. **Screen tests cover S1 only:**
   - scan and save, both late and current;
   - not the camera, the layout, or every save-error path;
   - the 409 and `imageId:` messages were checked in code and in Codex's round-1 synthetic browser run.
4. **The pure client logic tests live in the server suite** (`receipt-form`, `api-client` and `latest-scan`). They can move to `client/test/` later without changing what they check.
5. **The date picker is the browser's native one;** its display format follows the device locale.
6. **A long receipt gives a long form.** 23 rows were usable at 375 px.
7. **Earlier limitations stand,** as recorded in `review/task-07-response.md` and the files it cites. Among them: single instance, shared demo, ephemeral Render data, the guessed date and promo-line limits, and merchant grouping by tidied name.

## Carried requirements (must not be dropped)

- **Task 09 (list, detail, dashboard):**
  - Show `excludedNonSgd` and `missingTotal`, so the user can see why receipts aren't in the totals.
  - Every stats request sends an explicit `range`; the server has no default.
  - The receipt list shows "No total" instead of an amount.
  - Editing reuses `ReceiptForm`, keeping its Task 08 behaviour:
    - the currency is highlighted and blocks Save when empty;
    - rows without an amount must be removed or given one;
    - blank optional money is saved as `null`;
    - 409 and `imageId:` errors stay recoverable;
    - text is rendered literally.
  - Any new navigation or fetch-driven view change goes through `go()` and `runLatest`, or an equivalent guard, so late results can't replace newer screens.
  - Screen tests go in `client/test/`, with `fetch` stubbed, never calling Gemini.
- **Task 10:**
  - Verify Render's proxy hop count and `X-Forwarded-For` behaviour before relying on `trust proxy = 1`.
  - Serve `client/dist` without changing the JSON error contract for `/api/*`.
  - Start the photo clean-up in production through the same entry point (`index.ts`) and its shared image lock.
- **Privacy:**
  - Real receipts stay in the gitignored `Receipts/`.
  - Card digits are stripped on scan and on save.
  - Seed and test data stay fictional.
  - Abandoned photos are deleted after an hour (Shang, 3 Dec).
