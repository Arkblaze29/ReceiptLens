# Task 09: response to Codex round 2

**Date:** 4 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-09-codex-2.md` · **Reviewed commit:** `3e564d5` (range `59047de..3e564d5`)

## Verdict acknowledged: SHIP

Codex raised no new findings (no Blocker, Should fix or Nice to have). S1 and S2 are RESOLVED. Task 09 closes at `3e564d5`, and Task 10 may start once Shang says so. No code changed in this round.

| ID | Status | Fixed in |
|---|---|---|
| S1: a list retry could strand a successful reset in "Resetting…" | RESOLVED | `3e564d5` (`ReceiptList.tsx`: the reset has its own tracker, and pending list loads are invalidated when it succeeds) |
| S2: saved quantities in exponent form made an unchanged edit unsavable | RESOLVED | `3e564d5` (`receiptForm.ts`: `quantityText`) |

**Needs Shang:** nothing. There's no open decision on the stack, the data model or the milestone order. Starting Task 10 needs Shang's go-ahead, as usual.

Codex's independent checks went beyond ours. They're noted here as extra evidence, not as claims of ours:
- **S1, in-memory mutations:**
  - with the shared tracker restored, all 3 new S1 tests failed;
  - with the invalidation on success removed, 2 tests failed: the older-load test and the delayed-retry test.
- **S1, real-App probes:**
  - a failed reset's reload wins over a retry still pending;
  - under StrictMode, a late reset success or failure is ignored after the list is left and remounted.
- **S2, in-memory mutation:** with `String()` restored, 6 round-trip tests and the note-only screen test failed.
- **S2, sampling:** 19,992 positive finite values all rendered as accepted decimal text and kept their value through `draftFromReceipt` → `checkDraft`. That's a sample, not an exhaustive check.

**Codex's verification at `3e564d5`:**
- `npm test`: server 20 files, 482 tests; then client 3 files, 30 tests.
- `npm run build`, including the smoke check.
- The server typecheck, the client lint, and `git diff --check 59047de..HEAD`.
- All passed.

## Limitations (preserved; documented, not defects)
1. **Focus isn't moved on navigation.** A screen reader learns of a view change only through the new `h1`. This is tracked for the Task 11 polish pass.
2. **The detail can be stale in the shared demo.** It shows the receipt from the list or dashboard without re-fetching it. Someone else's change appears on reload, or as a 404 when editing or deleting.
3. **Inline confirms, not modal dialogs,** for delete and reset. Codex accepted this in round 1.
4. **The guards control the screen, not the server.** A request already sent still completes on the server after the user moves on.
5. **Not exercised in a browser:**
   - the detail's photo with a real uploaded image;
   - the image-failed fallback;
   - the S1 race, which is covered by the deferred-fetch screen tests and Codex's probes;
   - no camera, real-photo or deployed session was run by either side.
6. **Dev-only duplicate requests.** React StrictMode sends each load twice in dev, and the older answer is discarded.
7. **Earlier limitations stand,** as recorded in `review/task-08-response-2.md` and the files it cites. Among them: single instance, shared demo, ephemeral Render data, the guessed date and promo-line limits, merchant grouping by tidied name, and the stats reading the whole store.

## Carried requirements (must not be dropped)
- **Task 10 (production serve and Render deploy):**
  - Verify Render's proxy hop count and how forged `X-Forwarded-For` headers are handled before relying on `trust proxy = 1` for the per-IP scan limit.
  - Serve `client/dist` with an SPA fallback for non-`/api` GETs only. Keep the JSON error contract `{ error: { code, message } }` for every `/api/*` path, including unknown ones (404 `NOT_FOUND`).
  - Start the photo clean-up in production through the same entry point (`index.ts`), with its shared image lock.
  - Render free's ephemeral disk resets the data on sleep or redeploy; this is accepted and documented, and the shared-demo notice stays.
  - `GEMINI_API_KEY` goes only in Render's environment settings; Shang sets it, and Claude never handles the value.
  - Done when, on the live URL from a phone: upload → scan → correct → save → the dashboard updates.
- **Everywhere:**
  - Integer cents everywhere.
  - Late results never replace a newer screen.
  - Every stats request names its `range`.
  - "No total" is never shown as $0.00, and both `missingTotal` and `excludedNonSgd` are shown.
  - Editing reuses `ReceiptForm` and keeps its Task 08 behaviour.
  - Text is rendered literally.
- **Privacy:**
  - Real receipts stay in the gitignored `Receipts/`.
  - Card digits are stripped on scan and on save.
  - Seed and test data stay fictional.
  - Abandoned photos are deleted after an hour.
