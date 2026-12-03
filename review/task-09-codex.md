# Task 09 — Codex review

**Date:** 4 Dec 2026 (Asia/Singapore). **Committed state:** `59047de9838d6943f4df17bde6e61db84c0a5768` on `main` (`feat(client): add receipts list, detail, dashboard and demo reset`). Reviewed `git show HEAD` and the increment from `f223bf3`, every file listed in `task-09-summary.md`, and the interfaces they touch. Read the review protocol, Codex brief, plan scope and earlier response files, especially `task-08-response-2.md`. The working tree was clean before review, so the locally executed source matches the commit. No Gemini calls.

## Ranked findings

**Blocker:** none.

### S1 — Should fix: retrying the list can strand a successful reset in “Resetting…”

**File:** `client/src/components/ReceiptList.tsx:51–61`, with the competing list request at `:39–46` and retry at `:74–80`. **Category:** correctness / asynchronous state.

The list load and reset share one `latest` tracker. Reset correctly invalidates an older list load, but a later list retry also invalidates the reset. Its completion callbacks then never run, leaving `reset === 'running'` and the reset confirmation buttons disabled. This is reachable through the rendered controls: the list error and its enabled **Try again** button remain visible during a reset.

**Independently reproduced in the real App under jsdom, with deferred stubbed fetch:**

1. `GET /api/receipts` fails, displaying its retry button.
2. Press **Reset demo data → Yes, reset**; hold the POST response.
3. Press the list's **Try again**. Its GET succeeds with the pre-reset receipt list.
4. Release a successful reset response containing a different list.

Observed request order: GET → POST reset → GET. After the POST resolves, the page still shows the pre-reset row and disabled **Resetting…**, with no **Demo data restored.** message. This is a mutation the user stayed on screen to observe; it is different from the accepted behavior of ignoring a response after navigation.

**Fix:** prevent list retries from superseding a running reset, or separate mutation completion state from list-load generations while preserving unmount protection. The reset's final result must settle its controls and replace any older snapshot. Add a deferred screen regression for this ordering, covering both reset success and failure/reload. Retain the existing regression where a reset supersedes an earlier list load.

### S2 — Should fix: valid saved quantities can make an unchanged edit unsavable

**File:** `client/src/lib/receiptForm.ts:61` (`itemDrafts`, used by `draftFromReceipt` at `:95`); conflicts with decimal-only quantity validation at `:145–147`. **Category:** correctness / edit round trip.

`String(i.quantity)` switches to exponent notation for sufficiently small or large finite numbers, while `checkDraft` rejects that notation. Consequently a quantity accepted by both the create form and server cannot always pass back through the new edit flow unchanged.

**Independent reproduction:** create a draft with quantity text `0.0000001` and item amount `1.00`. `checkDraft` accepts it, and `receiptInputSchema` accepts the resulting input. After saving, `draftFromReceipt` renders its quantity as `1e-7`; checking that draft produces `items.0.quantity: Enter a number above 0` and `input: null`. The real App edit screen likewise disables **Save changes** without the user touching the quantity. The decimal input `1000000000000000000000` has the same failure after becoming `1e+21`. Controls `0.000001` and `0.5` round-trip successfully.

This is a low-frequency edge case, but it contradicts the stated unchanged-edit contract and can block an unrelated correction such as changing a note.

**Fix:** format stored quantities into decimal text accepted by the existing validator, preserving their numeric value, or otherwise reconcile the formatting/validation contract without weakening finite-positive validation. Existing tests deliberately reject user-entered exponent notation; decimal expansion avoids changing that policy. Add round-trip regressions at the exponent-format boundaries and a screen regression proving an unrelated edit remains savable. Preserve the Task 08 overflowing-quantity rejection.

**Nice to have:** no additional finding. The summary already tracks navigation focus for Task 11; it is not raised again here.

## Review focus answers

1. **Late results:** App navigation invalidates the App tracker; edit-save/delete success transitions check their token. List/dashboard trackers invalidate on unmount, and new loads invalidate older loads. The existing tests cover late edit/delete, older list versus reset, and older stats versus a new range. An independent StrictMode App probe confirmed the two initial stats requests are distinct and the older response cannot replace the newer figures. Range-tagged rendering also hides the previous period's figures while a different period loads. **S1 is the uncovered reverse ordering: a list retry supersedes the reset and strands its state.** No additional cross-screen replacement path was found in the reviewed code. Requests already sent still run on the server, as previously accepted.

2. **Edit round trip:** normal stored values retain category, currency, note and `imageId`; optional money keeps `null` distinct from `0`, and signed adjustment amounts survive. **It is not an exact round trip for all accepted quantities: see S2.** `ReceiptForm` is reused, so blank currency still blocks Save, unpriced rows still require an amount or removal, and optional blank money stays null. PUT still runs the server's shared validation and linear payment sanitizer, including Unicode decimal-digit removal; the client does not itself strip those digits. The existing 409 and `imageId:` recovery branches remain reachable. Independently exercised the edit-specific 400 path: the first PUT retained the image ID, **Save without the photo** changed it to null, and the second PUT returned to the updated detail.

3. **Counting honesty:** the dashboard sends an explicit `range` and renders both `excludedNonSgd` and `missingTotal`. The server's existing exclusive buckets are preserved: a non-SGD receipt with a missing total counts only in the non-SGD bucket. Detail can explain both facts without claiming those counters overlap. Null receipt totals read **No total** in list, recent rows and detail; missing optional amounts use an em dash. A zero aggregate when every receipt is excluded is the sum of counted receipts, accompanied by the exclusion notes, rather than a fabricated receipt total. No new unknown-as-zero path found. Money remains integer cents; bar percentages are display-only.

4. **Destructive actions:** delete and reset both require a separate affirmative action, say the operation cannot be undone, and disable their confirm controls while running. Delete mentions the photo when attached. Reset explicitly says **every receipt and photo in this shared demo** and restores four samples; that matches the accepted shared-demo model and global notice. The wording is sufficient. **S1 concerns completion/recovery, not missing consent.**

5. **Deviations:** inline confirmations satisfy the required confirmation step without a modal dependency. Putting reset beside the receipts it removes is reasonable. Passing an existing receipt to detail avoids a fetch but preserves a potentially stale snapshot; another user's edits/removal may only appear on reload or as a failed mutation. That disclosed trade-off is acceptable for the agreed shared demo and does not justify a storage/authentication redesign. Navigation focus and real-device/photo verification remain limitations rather than newly discovered blockers.

## Second opinions

**(a) Storage:** keep the accepted single-instance JSON store and ephemeral Render constraints; this client increment supplies no reason to migrate to SQLite.

**(b) Extraction:** keep the accepted Gemini approach; prior evaluation documents both successes and guessed-date/promo-line failures. This offline UI review adds no live accuracy, cost or quota evidence and does not establish a comparison with Tesseract.

**(c) Technical Execution risk:** S1 and S2 undermine reset recovery and correction reliability despite green suites. Fix those and retain the Task 10 proxy/header and production API-error checks; no numerical judging-score claim is made.

**(d) MVP scope:** the agreed list/detail/dashboard/reset scope remains appropriate. CSV export remains the one optional addition after core verification, paid for with decorative polish rather than validation, regression tests or submission material.

## Verification

| Check | Independently observed result |
|---|---|
| `npm test` | PASS: server 20 files / 459 tests; client 3 files / 26 screen tests |
| `npm run build` | PASS: client type-check/Vite build; server compilation and stock-Node smoke, including stats and sweep |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| `npm --prefix client run lint` | PASS, exit 0 |
| `git diff --check HEAD^ HEAD` | PASS |
| Deferred real-App jsdom reset/retry probe | REPRODUCED S1: successful reset ignored, old row retained, reset controls stranded |
| Pure create/server-validation/edit quantity probes | REPRODUCED S2 for `0.0000001` and `1000000000000000000000`; ordinary fraction controls pass |
| Real-App jsdom edit quantity probe | REPRODUCED S2: unchanged saved quantity disables Save changes |
| Independent StrictMode stats probe | PASS: older initial response discarded; explicit last-month request works |
| Real-App jsdom edit/photo-error recovery probe | PASS: missing-image error can be recovered by a second PUT with `imageId: null` |

The existing suites do not cover the two counterexamples. Probes ran from stdin using installed Node/tsx/jsdom/React dependencies and synthetic data; no test or application file was edited. No installations, credentials/environment-file reads, real-server entry-point execution, Gemini/external network calls, live data/reset operations, staging, commits, pushes or deployment. Builds regenerated ignored artifacts. Only this review report was authored.

No independent browser, camera, responsive-layout or real uploaded-photo session was run. Claude's browser results in the summary remain attributed evidence, not checks rerun by Codex. Task 10 must still verify Render proxy hop count / forged `X-Forwarded-For`, preserve JSON errors for `/api/*` when serving the client, and retain startup cleanup with the shared image lock.

**FIX FIRST — resolve S1 (reset superseded by list retry) and S2 (saved quantities fail unchanged editing), with regression evidence, before Task 10.**
