# Task 11 — Codex round-9 review

**Date:** 7 Dec 2026 (Asia/Singapore). **Committed state:** `96f77234663e5b3c10ef630cf4413d99d8170043` on `main`. Reviewed `git show HEAD` and `git diff ee2b9c7..HEAD`: Dashboard retry focus, the strengthened test, NOTES wording and task summary.

Read the protocol, Codex brief and earlier Task 11 summaries/reviews/responses through round 8, then `review/task-11-summary-7.md`. The working tree was clean at review start. Earlier resolutions and Shang's decisions remain closed. B1 stays Needs Shang.

## Ranked findings

**Blocker:** none. **Should fix:** none.

### Nice to have — existing path found by the requested wider control check

**N4 — Recover focus if the photo disclosure disappears while its summary is focused.**

**Location:** `client/src/components/ReceiptDetail.tsx:54–62` (unchanged by this increment).

When “Show the photo” has keyboard focus and the image fires `error`, `setPhotoMissing(true)` replaces the entire details/summary control with a paragraph. Focus falls to body. An independent StrictMode probe focused and opened the summary, fired a synthetic image error, and confirmed the fallback text plus body focus.

**Optional follow-up:** if the disappearing photo disclosure held focus, transfer it to a stable detail heading or the All receipts control; preserve another control's focus if the user already moved elsewhere. Add a focused-summary image-error regression. This is a pre-existing asynchronous image-failure edge, not a regression caused by the Dashboard fix and not a submission blocker. It is included because review-focus question 2 explicitly asks about other client controls, not just retry buttons.

## Review-focus answers

### 1. Dashboard retry matches the receipts-list fix

**Sources:** `client/src/components/Dashboard.tsx:25,44–46,69–74`; `client/src/components/ReceiptList.tsx` heading/retry handler; `client/test/Dashboard.test.tsx:130–146`.

The implementation uses the same sequence as the list: focus the persistent heading, then clear loaded state and increment the retry attempt. Thus Try again can unmount without losing keyboard focus, while the existing request-generation guard and explicit range behavior remain unchanged.

`tabIndex={-1}` makes the heading programmatically focusable without adding a sequential Tab stop or focusing it automatically. App already assigned the same value during navigation. The explicit JSX value additionally makes retry work for standalone Dashboard rendering before any parent focus manipulation.

The changed test focuses Try again before clicking, asserts heading focus immediately while loading replaces the error, then verifies the successful statistics. It strengthens the existing test rather than adding a new one. Independently removing the focus call through an **in-memory Vite transform**, with application source untouched and mutation application confirmed, makes this isolated test fail: body remains active instead of the Dashboard heading. The clean test passes.

Five independent StrictMode probes further verified:

- initial standalone Dashboard mounting/data load preserves an already-focused external input;
- a held retry immediately focuses the heading and keeps it focused after either success or another failure;
- if the user moves to another range control while that retry is pending, either outcome preserves that control's focus.

The heading remains tabindex -1 throughout. No focus-on-load effect, automatic refocusing after data arrival or extra API request was introduced.

### 2. Other controls that can disappear

Inspected App's view-changing actions, Upload, DemoNotice, Dashboard range/empty states, receipt-list/reset controls, receipt-detail controls and ReceiptForm recovery/item controls.

- App navigation and scan/save/edit/delete results use the already-reviewed view-focus logic.
- Delete/reset confirmations, list retry, row/bulk removal and photo detachment retain their preceding fixes.
- Upload actions either keep the upload controls while displaying a validation error or enter App's reading view with focus handoff. DemoNotice has no dismiss control.
- Dashboard range buttons remain mounted as ranges change; empty-state scan actions use parent navigation. The CSV link stays mounted and retains its disclosed browser-owned download behavior.
- **One additional conditional control does disappear:** the photo details summary on an image error (N4). Its focus loss was reproduced, rather than inferring that the entire client has no remaining such path.

This is a targeted source/control audit with one synthetic photo-error reproduction, not a full real-browser accessibility certification.

## Documentation and scope

The NOTES edit accurately extends the existing retry-heading entry to Dashboard and attributes it to a later review. README/Devpost counts remain unchanged and match execution: **555 server + 47 client = 602 tests**. No extra test was added in this increment.

Only the Dashboard's heading/ref/retry action and its test changed in application/test code. Money, storage, scanning, API contracts, range selection and previous focus fixes are unchanged. B1 remains **Needs Shang**: video, public repository, signed-out checks and deployed-version verification are not complete or newly checked here.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; no reason to migrate from this change.

**(b) Extraction:** retain Gemini plus human correction; no new live accuracy/cost evidence or Tesseract comparison was collected.

**(c) Technical Execution risk:** no required regression found; N4 is an optional existing focus edge. Real-browser/screen-reader behavior and existing owner-pending submission evidence remain unverified here, with no score prediction.

**(d) MVP scope:** retain the approved scope and prioritize submission evidence over feature additions.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 555 tests**; client **3 files / 47 tests**. |
| Additional `npm --prefix client test` | PASS: **47/47** again. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation, `smoke-dist: OK` including local socket serving. |
| Dashboard regression sensitivity | Removing heading focus in memory makes the isolated strengthened test fail. |
| Independent StrictMode/jsdom probes | **6 passed:** five Dashboard cases plus observation of the pre-existing photo-error/body-focus path (N4). |
| `git diff --check ee2b9c7..HEAD` | PASS. |

The photo-error probe asserts the observed body-focus outcome; its passing result demonstrates N4, not correct focus recovery. Temporary probe/config files were created only under review/ and removed. Requested checks regenerated ordinary ignored artifacts. No application/existing source edits, real browser/screen reader, Gemini/live-site or other network calls, credential/server.env reads, installations, staging, commits, pushes, publishing or deployment. Only this report remains authored.

**SHIP — Dashboard retry focus is verified at `96f7723`; no required fixes. N4 is an optional pre-existing follow-up from the wider audit. B1 remains Needs Shang before submission.**
