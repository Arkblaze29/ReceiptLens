# Task 11 — Codex round-7 review

**Date:** 7 Dec 2026 (Asia/Singapore). **Committed state:** `be468be7d9be5a689713f8ecfe5b633ef3db44af` on `main`. Reviewed `git show HEAD` and `git diff baaf010..HEAD`, covering the four outcomes in `review/task-11-summary-5.md`, their tests and documentation.

Read the protocol, Codex brief and preceding Task 11 summaries/reviews/responses through round 6, then the new summary. The working tree was clean at review start. Earlier accepted decisions remain closed. The prior Deferred response for N3 is superseded by this explicitly requested implementation; earlier reports/responses are preserved.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## N3 — RESOLVED: photo removal focuses an enabled stable target

**Sources:** `client/src/components/ReceiptForm.tsx:16–34,252–269`; `client/src/lib/receiptForm.ts` `checkDraft`; new invalid-draft App test.

Valid drafts still move focus to Save before the recovery button unmounts. Invalid drafts now focus the form's first error-marked control, falling back to its first input. The action remains `type="button"`: it detaches the photo without submitting or discarding edits. The committed regression requires an invalid item amount, disabled Save, removal of the recovery button and focus on that Amount input.

Independent StrictMode probes confirmed valid-draft Save focus, invalid-amount focus, and multiple-error DOM ordering: when currency and an amount are both invalid, the earlier Currency control receives focus. Neither invalid case loses focus to body.

## Review-focus answers

### 1. Pre-update validity check and fallback selector

Testing `check.input` before the queued image-id update is correct under the current rules. `checkDraft` carries `imageId` into the output but does not validate it as a condition of draft validity. Clearing it therefore changes the saved payload, not whether the other fields pass validation. The successful/error flags are not changed by photo removal, so the subsequent render does not immediately override the chosen focus target.

`Field` supplies `aria-describedby` only when its `error` is present, and current uses apply it to the corresponding input/textarea (including the currency input with a datalist). There are no help-only descriptions using that attribute inside this form. The selector therefore identifies an actual invalid, focusable control in current code, not the disappearing recovery button, a heading or an error paragraph.

For an aggregate `errors.items` message without any field marker, the fallback is Shop, the first input. This is a stable labeled control rather than Cancel or body, although it does not identify the aggregate problem itself. That specific branch was checked by source inspection, not an additional interaction regression; the summary accurately discloses that limit. Selecting the first invalid field in DOM order rather than the most recently edited field is an intentional, coherent policy. No new defect found.

### 2. Short failure announcement and clearing all exit paths

**Sources:** `client/src/App.tsx` `go`, `showScanResult`, `scan`, `saved` and the view focus effect; updated App tests.

The moved-focus predicate and scan-result identity guard are unchanged. When main/body retains focus, success still focuses the check-screen heading and failure focuses Try again, with the persistent announcement empty. When another control retains focus, success announces readiness; failure now announces exactly **“Scanning failed.”** while the existing alert contains the reason. The detailed error is no longer copied into both live messages. This verifies DOM/message separation, not exact screen-reader speech ordering.

Clearing is now consistent with current exits from a scan-result view:

- `go()` clears on user navigation, form cancellation and manual-entry transitions, while still invalidating pending results;
- a new scan clears before waiting for its result, including retry;
- a current successful create clears before opening “Receipt saved”;
- a failed save leaves the user on the check screen, so retaining its readiness announcement until they move on is consistent;
- stale create success cannot clear a newer announcement because the clear is inside the existing `latest.isCurrent(token)` branch;
- edit/delete start from views reached through `go()`, so their announcement is already empty.

Using `setAnnouncement` in the earlier-declared `go` closure is safe: the handler executes after the component has completed rendering and initialized its state hooks.

Independent StrictMode probes covered success/failure with main, body and tab focus; announcement clearing via home, Receipts and Cancel; failed save followed by successful retry; and scan retry clearing before the next result. All passed. No repeated heading-focus plus readiness-message path was introduced in those cases. Real screen-reader behavior remains unmeasured.

### 3. Documented CSV download limitation

**Source:** `README.md:148`; unchanged CSV link and export route.

Leaving the native-download failure behavior as the existing disclosed demo limitation is acceptable for this increment. README still explains that errors are not surfaced on the receipts page and browser behavior may include an error download. The summary explicitly records **no code fix** for this finding, rather than claiming improved recovery. No Blob-download state or unrelated route change is required by this review. Browser-specific download presentation was not retested.

## Tests and documentation

- The new invalid-draft photo test directly covers N3 while the existing valid-draft test retains normal Save-focus coverage.
- The moved-focus success test now requires announcement removal after going home; the new failure test requires the short status and full alert reason separately. Earlier focus/late-result tests remain present and pass.
- README and Devpost correctly state **555 server + 43 client = 598 tests**; “over 580” remains accurate.
- NOTES reflects the short failure announcement, clearing when leaving the result, and invalid-field focus. The first-input fallback for aggregate-only errors is further explained in the summary; it is not a return to the old body-focus behavior.
- B1 remains **Needs Shang**. Video, public repository, signed-out access and deployed-version checks are not completed or newly verified by this review.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; these client refinements do not warrant migration.

**(b) Extraction:** retain Gemini plus user correction; no new live accuracy/cost evidence or Tesseract comparison was collected.

**(c) Technical Execution risk:** no new required defect; real screen-reader/browser behavior, spreadsheet imports and existing owner-pending submission evidence remain outside this offline verification. No judging-score prediction.

**(d) MVP scope:** retain the approved scope and finish submission evidence rather than add features.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 555 tests**; client **3 files / 43 tests**. |
| Additional `npm --prefix client test` | PASS: **43/43** again. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation, `smoke-dist: OK` including local socket serving. |
| Independent StrictMode/jsdom probes | **14 passed:** six result/focus/message cases, three navigation-clearing cases, failed-save/successful-retry clearing, scan-retry clearing, and three photo-removal target cases. |
| `git diff --check baaf010..HEAD` | PASS. |

Probes used synthetic data and stubbed fetch. Temporary probe/config files were created only under review/ and removed. No application/test/documentation source was edited; requested commands regenerated ordinary ignored artifacts. No Gemini/live-site or other network calls, real browser/screen reader, credential/server.env reads, installations, staging, commits, pushes, publishing or deployment. Only this round-7 report remains authored.

**SHIP — N3 is resolved and all four outcomes reviewed at `be468be`; no new findings or required fixes. B1 remains Needs Shang before submission.**
