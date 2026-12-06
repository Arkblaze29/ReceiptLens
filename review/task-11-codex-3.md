# Task 11 — Codex round-3 review

**Date:** 6 Dec 2026 (Asia/Singapore). **Committed state:** `bcbba7d859ac6c48e097f49edd47c372d7321482` on `main`. Reviewed `git show HEAD` and `git diff 932b52f..HEAD`, covering all six post-SHIP changes in `review/task-11-summary-2.md`.

Read the review protocol, Codex brief, root handoff, original Task 11 summary, both earlier reviews/responses and the post-SHIP summary. The working tree was clean at review start. Previous required findings remain resolved; Shang's accepted decisions are preserved. B1 remains the existing Needs Shang gate and is not re-raised.

## Ranked findings

**Blocker:** none. **Should fix:** none.

### Nice to have

**N2 — Preserve focus when the user deliberately moved to another field during a save.**

**Location:** `client/src/components/ReceiptForm.tsx:55–57`.

Inputs remain editable during a pending save. If the user clicks Save, then focuses Shop and makes a valid edit before the request fails, the new effect unconditionally focuses Save. An independent StrictMode probe reproduced this. It interrupts the user's current editing even though that field never lost focus; this is broader than recovering focus dropped by disabling the submit button.

**Optional improvement:** restore Save only when focus was lost or remains associated with the submit action; preserve a different actively focused field/control. Add a deferred-save test for moving to a field before rejection. This is a small UX refinement, not a data-integrity defect or a reason to block this increment. It is separate from the earlier resolved schema-wording N1.

## Assessment of the six changes

### 1. CSV download-error limitation

**Sources:** `README.md:148`; `client/src/components/ReceiptList.tsx`; `server/src/routes/receipts.ts`.

The download remains a native `<a download>` without an application fetch/error handler. An export failure still answers the normal JSON error without an attachment header; the receipts page cannot show an in-app failure message. The README correctly discloses that browser-owned failure path and possible error-file behavior. Exact download-bar/file presentation across browsers was not newly measured here; it remains a browser-dependent limitation, not a newly implemented in-app recovery path.

### 2. Failed-save assertion and ReceiptForm focus recovery

**Sources:** `client/src/components/ReceiptForm.tsx:49–75,258–261`; `client/test/App.test.tsx` failed-save test.

The stronger committed assertion now requires the actual Save button, rather than merely excluding the heading. It passed in three consecutive full client-suite runs.

The new effect depends only on `saveError` and `saving`. It attempts focus when there is a recorded error and saving has finished. It does not fire on ordinary subsequent draft edits, and retrying clears the error before awaiting the new save. A successful retry therefore does not refocus the old Save button. The ref points to this form's submit button: “Save receipt” for new receipts or “Save changes” when editing.

Independent StrictMode probes verified:

- generic, `IMAGE_IN_USE` and `VALIDATION_ERROR`/`imageId:` failures focus the enabled Save button;
- later field edits do not repeatedly pull focus back;
- “Save without the photo” remains available for photo errors and does not itself retrigger this effect;
- if a user makes an invalid edit while saving, Save remains disabled and the focus attempt does nothing; current field focus remains, and correcting it later does not trigger delayed focus theft;
- a late save failure after navigating away cannot focus the unmounted form or disturb the new view;
- failed save → successful retry focuses the saved-view heading, with no later focus from the old form.

For photo conflicts, the effect chooses Save rather than the photo-recovery button. The error alert and recovery action remain available, so this is a target-selection tradeoff rather than a broken recovery flow. N2 records the additional optional refinement for a user already editing elsewhere when rejection arrives.

### 3. Removing saved-view role="status"

**Source:** `client/src/App.tsx:176–179`.

The saved view is reached by an accepted successful create result from a different view object. The App effect consequently focuses its “Receipt saved” h1; initial mounting cannot start in this view. A stale save after navigation does not open it at all, as intended. Removing its live-region role therefore leaves the current success-announcement path intact and avoids two announcement mechanisms for that transition.

The independent failed-save → successful-retry probe confirmed focus on that h1, `tabIndex === -1`, no saved-section status role and no residual form refocus. This is DOM/focus verification, not proof of exact speech output for every screen reader.

### 4. Four extra CSV starter characters

**Sources:** `server/src/lib/csv.ts:19–34`; `server/test/csv.test.ts`; `NOTES.md:38`.

The matcher adds only U+FE66 `﹦`, U+FE62 `﹢`, U+FE63 `﹣` and U+2212 `−` at the start of a text cell. All four committed helper cases pass. Independent checks covered 12 new-prefix cases with ordinary text, formula-like text, quotes, commas, CRLF and Unicode; five ordinary-text controls and negative/null money controls also passed.

A note beginning with `−` now intentionally gains an export apostrophe even when it is ordinary prose. The original string follows unchanged; saved app data is not mutated. Embedded lookalikes remain untouched. Money still bypasses the text guard, so numeric `-1.50` remains numeric. Non-spreadsheet readers may expose the leading apostrophe, as with the existing guarded ASCII text. Comments/NOTES correctly call the four additions precautionary and explicitly leave spreadsheet execution behavior unverified. No new evidence is claimed that these characters actually execute formulas.

### 5. App h1 → marked control → main focus order

**Sources:** `client/src/App.tsx:88–104,143`; new scan-failure test.

The initial-view identity guard remains intact, including StrictMode replay. Every normal content view has an h1; the reading screen has neither h1 nor marked control and falls back to main; the failed scan has the marked Try again button. That order matches the currently rendered views. Child updates, dashboard range changes and failed saves do not change App's view identity.

Only the heading/main target gets `tabIndex = -1`. The marked Try again button remains natively focusable and in sequential tab order. An independent StrictMode scan → failure → retry → failure probe confirmed that button focus has `tabIndex === 0` with no explicit tabindex attribute; retry focuses main while reading, and the next failure focuses Try again again. The existing status/alert roles remain for reading/error messages.

### 6. Demo cue and updated documentation

**Sources:** `docs/demo-script.md:23`; README example; `server/src/lib/stats.ts`; updated README/Devpost test counts.

The cue now matches the recorded example merchant `HARBOURLINE PROVISIONS (DEMO)`. Merchant grouping collapses whitespace and uses a lowercase grouping key while preserving a display spelling; it does not title-case this name. As before, model output can vary, so the cue describes the example rather than guaranteeing a future scan's spelling.

The new counts match the observed suites: **555 server + 38 client = 593**, still “over 580.” No change reintroduces the earlier reliability guarantees or asserts completion of B1.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; no new evidence warrants migration.

**(b) Extraction:** retain Gemini plus explicit correction; no new live accuracy, cost or Tesseract comparison was performed.

**(c) Technical Execution risk:** no new required defect; real-browser/screen-reader focus behavior and spreadsheet execution remain unmeasured, alongside the already disclosed shared/ephemeral-demo constraints.

**(d) MVP scope:** keep the approved scope; N2 can be considered without adding features, and the remaining submission work stays with Shang.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 555 tests**; client **3 files / 38 tests**. |
| Two additional `npm --prefix client test` runs | PASS: **38/38 each**, giving three consecutive full client-suite passes this round. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation, `smoke-dist: OK` including local socket serving. |
| `git diff --check 932b52f..HEAD` | PASS. |
| Independent StrictMode/jsdom probes | **8 passed**, including error types, invalid in-flight edits, unmount/late failure, successful retry, retry tab order, and N2's observed focus policy. |
| Independent compiled CSV checks | PASS: 12 new-prefix cases, five ordinary-text controls, negative/null money unchanged. |

Temporary probe/config files were created only inside review/ and removed. One initial probe run had an ambiguous selector for two item Amount inputs; correcting the probe to select the intended input yielded the eight passing cases above. This was a probe issue, not an application failure.

No real-browser/screen-reader or spreadsheet-app run was performed. No Gemini/live-site or other network calls, credential/private-receipt reads, installations, staging, commits, pushes, deployment or publishing. Requested checks regenerated normal ignored artifacts. No application/test/documentation source was edited; only this round-3 report remains authored.

**SHIP — all six post-SHIP changes are reviewed at `bcbba7d`; no required fixes. N2 is optional. B1 remains Needs Shang before submission.**
