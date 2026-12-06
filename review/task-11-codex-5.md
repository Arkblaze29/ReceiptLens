# Task 11 — Codex round-5 review

**Date:** 7 Dec 2026 (Asia/Singapore). **Committed state:** `922a2840a045bc7f42513d543c39ed67f89e71ea` on `main`. Reviewed `git show HEAD` and `git diff f65a0bd..HEAD`, covering all five changes in `review/task-11-summary-3.md`.

Read `review/README.md`, the Codex brief, `CODEX_HANDOFF.md`, round-4 review/response and the new summary. Inspected changed source/tests/docs, relevant review history and Git history. The working tree was clean at review start. Earlier resolutions and Shang's decisions are preserved; B1 remains the existing Needs Shang gate, not a new finding.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Assessment of the five changes

### 1. Explicit CSV BOM and formula-character escapes — verified equivalent

**Sources:** `server/src/lib/csv.ts:25,57`; `server/test/csv.test.ts:17,77–79`; newly compiled `server/dist/server/src/lib/csv.js`.

Compared the pre-change and current `FORMULA_START` expressions for **all 65,536 BMP code units**: their membership is identical, with exactly 15 starters. Both expressions are non-Unicode character classes containing only BMP characters, so neither adds supplementary-plane matches. This is a representation change, not an expanded guard. All matched characters still receive the same apostrophe/CSV escaping behavior.

The CSV source, CSV test source and compiled CSV module each contain **zero raw U+FEFF characters**. The compiled export still begins with code point U+FEFF and the actual UTF-8 bytes **EF BB BF**, rather than a literal backslash-u sequence. Source/test escape spelling now makes the intended BOM explicit; the regression's `startsWith` argument is no longer an invisible character that could silently become an empty string. Existing CSV tests pass, including header, CRLF, quoting, formula and exact-money cases. Spreadsheet execution/import behavior was not retested.

### 2. Review-status wording — consistent with the recorded history

**Sources:** `README.md:136`; `docs/devpost.md:43,70`; Task 00 response/re-review, Task 07 review and closing commits, and Tasks 01–06/08–11 review rounds.

Every task 00–11 has reached SHIP in the recorded history through `f65a0bd`. “All but one went back for fixes” is supported: Task 07 closed at round 1 without required fixes (`301b308`); the other tasks have recorded correction rounds. In particular, Task 00's initial verdict was a qualified planning-only SHIP, but its response accepts and fixes planning findings S1–S5/N1/N2 before the revised-plan review and initial planning commit. Therefore “went back for fixes” is accurate; it should not be read as “every one of those tasks initially received FIX FIRST.”

The new wording records prior task review outcomes, not an assertion that this latest post-SHIP increment was already reviewed or that submission steps are complete. B1 remains explicitly pending in the review records. No owner disclosure decision is reopened.

### 3. NOTES focus-bug entries — accurate

**Source:** `NOTES.md:77–79`; changes in `bcbba7d`, `3b8b208` and this increment.

The entries correctly describe the original failed-save focus loss, the follow-up that preserves another field's focus, and the asynchronous scan-result focus issue. The current implementation recovers lost focus while preserving a deliberate focus move. The scan entry's “where the reading screen put it” describes main focus plus recovery from body/null; it does not introduce another focus rule. Exact real-browser disabled-control and speech behavior remain unmeasured, as previously disclosed.

### 4. Explicit blur in the failed-save test — isolated coverage now works

**Source:** `client/test/App.test.tsx:178–195`.

After submitting, the test explicitly blurs Save and asserts that body is active **before** releasing the failed response. This directly establishes the lost-focus precondition, independently of jsdom's handling of a newly disabled button. It is an appropriate synthetic model of the recovery case, without claiming every real browser loses focus in the same way.

Independently ran only this test: **PASS**. Then applied an **in-memory Vite transform** reducing ReceiptForm's recovery condition to `active === submitButton.current`, removing the null/body branches. The same isolated test **failed**, leaving body active instead of Save. The applied mutation was confirmed by the probe harness. Source files were never modified. Thus the particular isolated-test limitation recorded in round 4 is closed.

### 5. Conditional focus for scan-result views — verified

**Sources:** `client/src/App.tsx:53–71,100–117`; `client/test/App.test.tsx:169–176`.

`showScanResult` records the exact new view object before setting state, and only the current scan's success/failure callbacks call it through `runLatest`. The focus effect identifies that object and permits an automatic focus move only when the active element is null, body or this App's main region. Another focused element is preserved. The normal h1 → marked control → main target selection then remains unchanged.

This covers both outcomes: a successful current scan normally focuses “Check what was read”; a failed current scan normally focuses the marked Try again button. Focusing a persistent tab without activating it does not cancel the scan or prevent the result screen from opening; it only prevents focus theft. Clicking a tab still invalidates the pending scan through the existing navigation guard, so its late success or failure cannot change the view or focus.

The last result ref is not cleared, but subsequent user-created views and reading views have different object identities. They are not misclassified as scan-result views. Retry starts a new reading-view object and moves focus to main; its eventual result is recorded as a new object. Recording `focusedView.current` before an intentional focus skip prevents later unrelated renders from retrying that skipped move. StrictMode initial-mount behavior remains unchanged.

**Nine independent StrictMode/jsdom cases passed:**

- success and failure with focus on main, body or the Dashboard tab (six cases);
- failed scan → Try again → successful scan, checking main then verification-heading focus;
- late success and late failure after clicked navigation, preserving the receipts view/heading and subsequent user navigation (two cases).

Failed-result Try again buttons remain in sequential tab order (`tabIndex === 0`). Null was checked by source inspection rather than forcing a real document to report null. Save/edit/delete focus policies are intentionally unchanged by this scan-specific fix.

## Review-focus conclusions

- All five changes match their described scope, and no introduced regression requiring a fix was found.
- README/Devpost counts match execution: **555 server + 40 client = 595**; “over 580” is still correct.
- Earlier CSV safety, exact money, correction-flow and N2 assessments remain closed; this commit does not change their underlying policies.
- B1 remains Needs Shang. This report does not claim video, public access, signed-out checks or deployed-version verification is complete.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; no new reason to migrate.

**(b) Extraction:** retain Gemini plus human correction; no new live accuracy/cost evidence or Tesseract comparison was collected.

**(c) Technical Execution risk:** no new required defect. Real-browser/screen-reader behavior, spreadsheet imports and the existing owner-pending submission evidence remain unverified here; no score prediction.

**(d) MVP scope:** keep the approved scope and finish the remaining submission work rather than add features.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 555 tests**; client **3 files / 40 tests**. |
| Two additional `npm --prefix client test` runs | PASS: **40/40 each**, three consecutive full client-suite passes. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation and `smoke-dist: OK`, including local socket serving. |
| Isolated failed-save test | PASS on committed source; fails under confirmed in-memory removal of lost-focus recovery. |
| Additional focus probes | **9/9 PASS** under StrictMode/jsdom. |
| CSV equivalence/BOM probes | PASS: all BMP code units, zero raw FEFF in source/test/compiled module, emitted EF BB BF. |
| `git diff --check f65a0bd..HEAD` | PASS. |

Temporary probe/config files were written only under review/ and removed. No application/test/documentation source was changed. Requested commands regenerated normal ignored build/test artifacts. No Gemini/live-site or other network calls, credential/private-receipt reads, installations, staging, commits, pushes, deployment or publishing. Only this round-5 report remains authored.

**SHIP — all five changes are verified at `922a284`; no new findings or required fixes. B1 remains Needs Shang before submission.**
