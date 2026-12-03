# Task 09 — Codex second-round review

**Date:** 4 Dec 2026 (Asia/Singapore). **Committed state:** `3e564d5314b4353bff9aa5961283e6a5670b0525` on `main`. Reviewed `git show HEAD` and `59047de..HEAD`, including both fixes, new tests, response and NOTES entries. Read `review/README.md`, the Codex brief, Task 09 summary, first-round review and response, with the earlier accepted decisions and Task 08 carried requirements preserved. The working tree was clean at review start, so local verification exercised the committed source.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## S1 — RESOLVED: a list retry cannot supersede a running reset

**Source:** `client/src/components/ReceiptList.tsx:34–35,52–65`.

The reset now uses its own `resetLatest`, independently invalidated on unmount by `useLatest`. A list retry changes only the list tracker, so the reset's success/failure callback still runs. On success, `latest.invalidate()` makes every pending list response stale before applying the reset list and settling the panel. On failure, the error is displayed and incrementing `attempt` starts a fresh list load, superseding an older retry. Both fixes are necessary: separate reset tracking alone would still allow a delayed GET to restore an old snapshot after reset success.

The three new deferred-fetch screen tests cover retry-before-success, retry-after-success, and reset-failure/reload. The original older-load-versus-reset regression remains green.

**Independently checked test sensitivity without editing source files:** a Vite transform restored the shared tracker in memory; all **three new S1 tests failed**, while the other 15 receipt screen tests passed. Removing only success-time list invalidation in memory failed **two** tests: the existing older-load test and the new delayed-retry test. These are behavioral failures, not missing-import failures.

**Additional real-App jsdom probes:** a failed reset's fresh reload wins even when the prior retry is still pending and completes afterward. Under StrictMode, both a late reset success and a late reset failure are ignored after leaving and remounting the list: neither replaces the new list nor initiates a reload on its behalf. No new request-tracker regression found.

## S2 — RESOLVED: saved quantities survive the edit round trip

**Source:** `client/src/lib/receiptForm.ts:61–76`.

`quantityText` expands the shortest numeric string by moving the decimal point and padding zeros; `itemDrafts` uses it for saved receipts and scans. For positive finite quantities, JavaScript's exponent-format thresholds put the point outside the significand digits, so both expansion branches have nonnegative padding lengths. The helper does not apply rounding or money arithmetic. Null quantities still become blank.

The new boundary tests include `1e-7`, fractional mantissas, the smallest positive subnormal and largest finite number, plus ordinary-number controls. The note-only screen edit now sends the original quantity in its PUT. The decimal-only input policy and finite-positive validator are unchanged: typed exponent notation and the Task 08 400-digit overflow remain rejected.

**Independently checked test sensitivity:** replacing only `quantityText(i.quantity)` with `String(i.quantity)` in memory makes **six round-trip tests fail** and, in a separate process, makes the new note-only edit screen test fail. The helper export remains present, so these failures prove the broken behavior is detected independently of tests that merely require the new function to exist.

An additional deterministic probe sampled **19,992 positive finite IEEE-754 values**: each rendered as accepted plain decimal text, parsed back to the same number, and retained that number through `draftFromReceipt` → `checkDraft`. This supplements the committed boundary regressions; it is not an exhaustive enumeration.

## Carried requirements and review focus

- **Late results:** App navigation/edit/delete guards, dashboard range guards and `useLatest` cleanup are unchanged. The reset's additional tracker preserves unmount invalidation, confirmed by the independent StrictMode probes above.
- **ReceiptForm behavior:** `ReceiptForm`, `checkDraft` validation and the server save/sanitizer path are unchanged. Currency remains required, unpriced rows require correction/removal, blank optional money remains null, signed lines remain supported, photo 400/409 recovery remains available, and text is rendered literally. The edit round trip now also handles the exponent-format quantities from S2.
- **Stats and counting:** the API helper and dashboard still send an explicit range and show both `missingTotal` and `excludedNonSgd`. List/recent/detail null totals remain **No total**. These files, shared money/totals code and server source have no changes in this range; their existing tests pass.
- **Integer cents:** money parsing/formatting and totals arithmetic are unchanged. The new decimal expansion is for quantity only; it introduces no floating-point price/total calculation.
- **Destructive actions and deviations:** confirmations and shared-demo wording remain intact. Inline confirmation, reset placement, the disclosed stale detail snapshot and Task 11 focus work retain their first-round assessment; no decision is reopened.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON store and ephemeral Render constraints; neither fix warrants SQLite or an architecture change.

**(b) Extraction:** retain Gemini and the correction flow; this offline review adds no live accuracy/cost evidence or measured comparison with Tesseract.

**(c) Technical Execution risk:** S1/S2 are resolved with sensitive regressions. The remaining deployment risk is Task 10's proxy/header verification and preservation of JSON API errors when serving the client; no judging-score prediction is made.

**(d) MVP scope:** retain the agreed scope. CSV remains optional after core verification, funded by reducing decorative polish rather than checks or submission evidence.

## Verification

| Check | Independently observed result |
|---|---|
| `npm test` | PASS: server 20 files / **482 tests**, client 3 files / **30 tests**; rerun green after the in-memory mutation checks |
| `npm run build` | PASS: client type-check/Vite; server compilation and stock-Node smoke including stats/sweep |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| `npm --prefix client run lint` | PASS, exit 0 |
| `git diff --check 59047de..HEAD` | PASS |
| S1 shared-tracker mutation | Three new S1 screen regressions fail as expected |
| S1 success-invalidation mutation | Existing older-load and new delayed-retry regressions fail as expected |
| S2 old item-conversion mutation | Six round-trip regressions and the new screen regression fail as expected |
| Independent reset failure/pending-retry and StrictMode unmount probes | PASS |
| Deterministic quantity sampling | PASS for 19,992 positive finite values |

Mutation checks used programmatic Vitest/Vite transforms in memory; no application or test file was replaced, reverted or edited. Runs sharing a process initially exposed transform-cache reuse, so the affected screen mutation was rerun in an isolated process; only the confirmed results are reported above. Final fresh-process `npm test` passed on the unchanged committed source.

No Gemini/external network calls, installations, credential/environment-file reads, real-server entry-point execution, live data/reset operations, staging, commits, pushes or deployment. Tests/probes use stubbed transport and synthetic/temp data. Builds regenerated ignored artifacts. Only this report was authored. No independent browser/camera, real uploaded-photo or deployment session was run; Claude's browser evidence remains attributed to the response. Preserve Task 10's Render proxy hop/X-Forwarded-For checks, JSON `/api/*` errors, and production startup cleanup with the shared image lock.

**SHIP — Task 09 S1 and S2 are verified at `3e564d5`; no new findings or required fixes. Task 10 may start.**
