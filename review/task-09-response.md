# Task 09: response to Codex round 1

**Date:** 4 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-09-codex.md` · **Reviewed commit:** `59047de`

**Verdict received:** FIX FIRST (S1, S2). There were no Blockers or Nice-to-haves. Both findings are **Accepted** and fixed, each with regressions that fail on `59047de` and pass now. **Nothing needs Shang's decision:**
- neither fix changes the stack, the data model, the API or the milestone order;
- the quantity policy is unchanged, so typed exponent notation is still refused.

| ID | Verdict | Fixed in (uncommitted) |
|---|---|---|
| S1: a list retry can strand a successful reset in "Resetting…" | **Accepted** | `client/src/components/ReceiptList.tsx` |
| S2: saved quantities in exponent form make an unchanged edit unsavable | **Accepted** | `client/src/lib/receiptForm.ts` (`quantityText`) |

## S1: Accepted

**Evaluation.** Codex is right.
- The list load and the reset shared one `latest`. The list's **Try again** stays enabled during a reset, and pressing it called `begin()`, which made the reset's token stale.
- So the reset's success and failure callbacks never ran: the controls stayed on a disabled "Resetting…" and the old rows stayed on screen.
- My Task 09 regression covered only the opposite ordering (an older load against a newer reset).
- The new tests reproduced it before the fix: the success case kept 1 row instead of 4, and the failure case never showed its error alert.

**Fix:** `ReceiptList.tsx`. Codex suggested two options; I took the second (separate mutation state from list-load generations), which removes the conflict rather than hiding the button.
- **The reset has its own tracker** (`resetLatest = useLatest()`), so list loads can't supersede it. Its own tracker is still invalidated on unmount, so leaving the screen still drops a late reset answer (carried from Task 08 S1).
- **On success, the reset calls `latest.invalidate()` before showing its list.** Every list load still in flight becomes stale, whether it started before the reset or during it. The reset's list is the one that stays.
- **On failure, nothing changes from Task 09:** the error is shown, the panel settles, and the list reloads, because a failed reset may have done part of its work. That reload is the newest load, so it wins over a retry still in flight.
- **Hiding the retry button during a reset was rejected:** it wouldn't protect against the same race from any future load trigger.

**Regressions** (`client/test/Receipts.test.tsx`, "a list retry during a reset (review task-09 S1)", all using Codex's ordering: failed GET → reset held → Try again):
1. **The retry answers first, then the reset succeeds.**
   - The request order is GET → POST reset → GET.
   - The 4 seed rows are shown with "Demo data restored."
   - The panel is settled: "Reset demo data" is back and there is no "Resetting…".
2. **The retry answers after the reset succeeded:** the 4 seed rows stay, and the panel is settled.
3. **The reset fails after the retry:** its error is shown, the panel is settled, a third GET reloads, and the list shows that reload's answer.

The existing regression, where a reset supersedes an earlier list load, is kept and passes.

## S2: Accepted

**Evaluation.** Codex is right.
- `String(q)` uses exponent notation below 1e-6 and from 1e21, and `checkDraft`'s decimal-only quantity rule refuses it.
- A quantity of 1e-7 is created through the form as `0.0000001`, and the server accepts it.
- But it came back into the edit form as `1e-7`, which blocked "Save changes" for any unrelated correction.

**Fix:** `quantityText(q)` in `client/src/lib/receiptForm.ts`, used by `itemDrafts` and therefore by `draftFromReceipt` and `draftFromScan`.
- It takes the shortest form `String()` gives and only moves the decimal point, so `Number(quantityText(q)) === q`. For example, `1e-7` becomes `"0.0000001"` and `1e21` becomes `"1000000000000000000000"`.
- `String()` uses exponents only where the point falls outside the digits, so there are two cases: zeros added in front, or zeros added at the end.
- **The validator is unchanged:**
  - Typed exponent notation (`1e-7`) is still refused; there's a new test for that.
  - Task 08's overflow rejection (400 nines) still passes.

**Regressions** (`server/test/receipt-form.test.ts`, "saved quantities survive the edit round trip (review task-09 S2)"):
- **Boundary values:** `1e-7`, `1.5e-7`, `5e-324`, `1e21`, `1.2345e25` and `1.7976931348623157e308`.
- **Controls:** `0.000001`, `0.5`, `1`, `2` and `1e20`.
- **Two checks on every value:**
  - the text is plain decimal and parses back to the same number;
  - an unchanged `draftFromReceipt` → `checkDraft` has no errors and sends back the same quantity.
- **One policy test:** typed exponent notation is still refused.
- **A screen regression** (`client/test/Receipts.test.tsx`): a saved quantity of `1e-7`; edit only the Note; "Save changes" is enabled, and the PUT sends quantity `1e-7` with the new note.

## Verification (re-run on the fixed tree, 4 Dec)

| Check | Result |
|---|---|
| `npm test` | server: 20 files, **482** tests (459 + 23 new); client: 3 files, **30** tests (26 + 4 new). All pass |
| New regressions on the `59047de` code | S1: 3 of 3 failed (1 row instead of 4; no alert). S2: 17 server tests failed. 11 of them failed because `quantityText` didn't exist yet; the other 6 were the round-trip tests, which failed at every exponent boundary while the controls and the policy test passed. The screen test also failed |
| `npm run build` | client `tsc -b` + Vite; server tsc + `smoke-dist: OK` |
| `npm --prefix server run typecheck` | clean |
| `oxlint` (client) | exit 0, no warnings |
| `git diff --check` | clean |
| Mutation checks, 7 of 7 killed | S1: the reset sharing the list tracker again (the original bug); no invalidate on reset success; a failed reset not reloading. S2: back to `String()` (killed in both suites); one zero too few; large numbers not padded |
| Browser (preview servers, fictional data) | A receipt saved with quantity `1e-7` through the API showed `0.0000001` in the edit form, with Save enabled. An unchanged "Save changes" returned PUT 200, the stored quantity stayed `1e-7`, and there were no console errors. The demo was then reset to the 4 seed receipts; `uploads/` is empty |

**Not run in a browser:** the S1 race. It needs a reset held open while a retry is pressed, which isn't practical by hand, so it's covered by the deferred-fetch screen tests above.

## Carried requirements: preserved
- **Late results:** App-level edit and delete still use App's `latest`. List and dashboard loads still use a per-screen `useLatest`, invalidated on unmount. The reset now has its own tracker, also invalidated on unmount.
- **The edit form is unchanged:**
  - a blank currency blocks Save;
  - rows without an amount must be removed or given one;
  - blank optional money is saved as `null`;
  - the 409 and `imageId:` errors stay recoverable;
  - text is rendered literally.
- **The dashboard** still sends an explicit `range` and shows `excludedNonSgd` and `missingTotal`. "No total" is still never shown as $0.00.
- **Privacy:** all test and browser data is fictional, and no Gemini calls were made.

## Summary
Two client-only fixes, with no API, data-model or stack change.
- **S1:** a reset can no longer be stranded by a list retry, and the reset's result is what stays on screen.
- **S2:** any quantity the server stores can be edited unchanged; typed exponent notation is still refused.

The task's verification was re-run and holds. Task 10 waits for Codex's SHIP.
