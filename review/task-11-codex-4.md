# Task 11 — Codex round-4 review

**Date:** 6 Dec 2026 (Asia/Singapore). **Committed state:** `3b8b20849d8a172d1c93d848c91d14b6fdc43df2` on `main`, `fix(client): keep focus in a field the user moved to during a failed save (task-11 round 3 N2)`.

Reviewed `git show HEAD`, including the N2 implementation, new App test, existing failed-save test, count updates and committed round-3 records. Read `review/README.md`, the Codex brief, `CODEX_HANDOFF.md`, `review/task-11-summary-2.md`, round-3 review and response. Working tree was clean at review start. Accepted decisions and earlier resolutions are preserved.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## N2 — RESOLVED: restore lost focus without taking it from another element

**Sources:** `client/src/components/ReceiptForm.tsx:50–60,69–79,261`; `client/test/App.test.tsx:165–200`.

The effect first exits without an error or while saving. Once a save has failed and saving has finished, it snapshots `document.activeElement` and focuses this form's submit button only if the active element is null, the document body, or the submit button itself. Every other focused element is left alone, whether it is a form input, another button or an element outside the form. There is no blur call or alternative unconditional focus in this effect.

The ref still targets “Save receipt” for a new receipt and “Save changes” for editing. A successful retry clears the error, so it cannot trigger error recovery. Unmounting removes the form/ref/effect. Ordinary field edits do not change the effect dependencies. If the draft becomes invalid while saving, the submit button remains disabled and cannot take focus; correcting the draft later does not independently rerun the effect. These lifecycle properties are unchanged from round 3.

The new App test reproduces the reported sequence: submit, focus Shop, edit its value, then release a 500 response. It requires the error alert, Shop retaining focus and the typed value remaining intact. The existing failed-save test still requires focus on Save for the ordinary recovery path. Both passed in repeated full client runs.

### Independent regression-sensitivity checks

Used a temporary Vite review configuration to transform ReceiptForm **in memory only**, leaving repository source untouched:

- Restoring unconditional `submitButton.current?.focus()` makes the new N2 test fail: Save is active instead of Shop.
- Keeping only `active === submitButton.current` and removing the null/body recovery branches makes the **full client suite** fail the existing failed-save test: body remains active instead of Save. The other 38 tests pass under that deliberate mutation.

**Test limitation:** the second mutation survived when the failed-save test was run in isolation. This reproduces the earlier documented context dependence of jsdom focus behavior. Full-suite execution detects the missing lost-focus branch, but that isolated test alone does not prove the branch is exercised. This is a verification qualification, not evidence of a defect in the committed guard. The explicit null branch was checked by source inspection, not by making a real browser return null.

No new application regression was found. This patch changes only the focus condition, its comment, the regression test and test-count documentation; App navigation focus, saved-view announcements and CSV behavior are unchanged.

## Review-focus and documentation answers

1. **Allowed focus restoration:** the source condition is exactly null/body/the same submit button; another active element is preserved. The new regression catches the original focus-stealing behavior.
2. **Lost-focus recovery:** retained by the committed guard and detected by the existing failed-save test in full-suite mutation checking, subject to the isolated-run limitation above.
3. **Counts:** README now states **555 server tests / 23 files** and **39 client tests / 3 files**; Devpost has the same 555/39 counts. Independent execution confirms **594 total**, so “over 580” remains accurate.
4. **B1:** remains **Needs Shang** in the response. This review does not re-raise it or claim video, public access, signed-out checks or deployed-version verification is complete. SHIP is for this code/documentation increment, not final submission readiness.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; this focus fix provides no reason to migrate.

**(b) Extraction:** retain Gemini plus user correction; no new live accuracy, cost or Tesseract comparison was performed.

**(c) Technical Execution risk:** no new required defect; real-browser/screen-reader behavior remains unmeasured, alongside existing disclosed demo constraints and the owner-pending submission evidence.

**(d) MVP scope:** keep the approved scope; no additional feature is warranted by this review.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 555 tests**; client **3 files / 39 tests**. |
| Two additional `npm --prefix client test` runs | PASS: **39/39 each**, three consecutive full client passes before mutation checks. |
| Final client run after removing the mutation configuration | PASS: **39/39** on unmodified committed application source. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation, `smoke-dist: OK` including local socket serving. |
| In-memory mutations | Unconditional-focus mutation rejected by N2 test; removed lost-focus branches rejected by full client suite; isolated-test qualification recorded above. |
| `git diff --check HEAD^..HEAD` | PASS. |

No Gemini/live-site or other network calls, credential/private-receipt reads, installations, staging, commits, pushes, deployment or publishing. No real browser or screen reader was used. The temporary review configuration was removed; requested checks regenerated normal ignored artifacts. Application and existing source files were preserved. Only this report remains authored.

**SHIP — N2 is resolved at `3b8b208`; no new findings or required fixes. B1 remains Needs Shang before submission.**
