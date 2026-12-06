# Task 11 — Codex round-6 review

**Date:** 7 Dec 2026 (Asia/Singapore). **Committed state:** `2a67792e823ba4ffb23b92fdcb247f2a161501c1` on `main`. Reviewed `git show HEAD` and `git diff fa68996..HEAD`, including both fixes, tests, count updates and NOTES entries.

Read the protocol, Codex brief and preceding Task 11 summaries/reviews/responses through round 5, followed by `review/task-11-summary-4.md`. Previous resolutions and Shang's accepted decisions remain closed. The working tree was clean at review start. B1 remains the existing Needs Shang gate.

## Ranked findings

**Blocker:** none. **Should fix:** none.

### Nice to have

**N3 — Provide a focus fallback when removing the photo from an invalid draft.**

**Location:** `client/src/components/ReceiptForm.tsx:256–259`, with the disabled submit condition at line 269.

After a photo-conflict save failure, a user can make an item amount invalid and then choose “Save without the photo.” Save is disabled, so its `.focus()` does nothing. The clicked recovery button then unmounts and focus falls to body. An independent StrictMode probe reproduced this; the valid-draft case correctly focuses Save.

**Optional improvement:** when Save is disabled, focus a stable fallback such as the first invalid input or Cancel before removing the recovery button. Add an invalid-draft regression alongside the new valid-draft test. This is a remaining edge of the pre-existing focus problem, explicitly identified in the summary, rather than a new data-loss/crash regression. It does not block this increment.

## Review-focus answers

### 1. Announcement condition, clearing and duplicate heading announcements

**Sources:** `client/src/App.tsx:53–87,148–153`; existing scan-result focus effect.

The persistent `.sr-only[role="status"]` is mounted empty before a scan completes. `showScanResult` fills it only when `focusMovedAway()` reports an active element other than null, body or main. The effect uses the same predicate to skip automatic focus. In the current reading view, main persists and the ordinary alternate focus targets are the persistent header controls, so the predicate is consistent across result handling and the committed effect in the tested cases.

When main/body retains focus, success moves focus to the check-screen heading and leaves this live region empty; failure moves focus to Try again and also leaves it empty. When a tab keeps focus, success/failure fills the live region without moving focus. New scans clear it before waiting for the next response. A retry can therefore replace empty content with the same failure text again, rather than leaving unchanged text that might never produce another live update.

Independent StrictMode probes verified both outcomes with main, body and tab focus, and verified that the live-region DOM node persists. They also verified announcement clearing on retry, a repeated identical failure updating after that clear, and no new announcement from a late result invalidated by clicked navigation.

There is no duplicate **heading-focus plus this new live-region message** in these cases. Existing verify-screen status regions and the failure `role="alert"` still exist; no claim is made about exact speech ordering or deduplication across all assistive technologies. A real screen reader was not used.

The last announcement intentionally stays in the region across later navigation until the next scan. Unchanged content does not itself create another DOM update, though it remains available when browsing the accessibility tree. This is disclosed in the summary and does not falsely mark another scan as newly completed.

### 2. Hoisted mainRef/helper versus the prior nine focus cases

The ref still points to the same main element. The helper expresses the same null/body/main test previously inline in the effect. The scan-result identity guard, initial-view identity guard and h1 → marked control → main target order are unchanged. `runLatest` still prevents stale callbacks from calling `showScanResult` after navigation.

Re-ran the nine round-5 scenarios under StrictMode with additional announcement assertions: success/failure with main/body/tab focus (six); failed scan → retry → success (one); late success/failure after clicked navigation (two). **All passed.** Try again remains focused for an ordinary failed scan and retains `tabIndex === 0`. Hoisting did not change those behaviors.

### 3. Save without the photo when Save is disabled

**Sources:** `client/src/components/ReceiptForm.tsx:252–275`; new App recovery test.

For a valid draft, the click handler queues the image-id removal and focuses the still-mounted, enabled Save button before React removes the clicked button. Both the committed test and an independent StrictMode probe pass. It neither submits the form nor performs another save; the recovery button is `type="button"`.

For an invalid draft, focusing disabled Save is harmless as an operation but does **not** preserve keyboard focus. Photo removal still succeeds without submitting invalid data; focus falls to body. N3 records the optional fallback needed to cover that case. The new committed test covers only the enabled-Save case, so it should not be presented as proof of invalid-draft focus recovery.

### 4. Rewritten status queries

**Sources:** `client/test/App.test.tsx` late-scan test; `client/test/Receipts.test.tsx` reset and retry-during-reset tests.

The reading query still requires the “Reading receipt” content, now with an explicit assertion that its containing element has `role="status"`. Both reset queries still require the successful “Demo data restored.” text and its status role. Selecting by the intended message avoids ambiguity with the new always-present status region and does not drop the prior semantic check. The exact reset-message assertion is slightly stricter than the previous substring assertion. The suite passes.

## Documentation and scope

- README and Devpost now state **555 server + 41 client tests = 596**, matching independent execution; “over 580” remains accurate.
- NOTES correctly records the moved-focus announcement and the normal valid-draft photo-recovery behavior. Its blanket photo-focus description has the invalid-draft qualification recorded as N3 here.
- No new API, model, data/storage, CSV, upload, dependency or deployment change is present. Earlier accepted disclosure/example/scope decisions are preserved.
- B1 remains **Needs Shang**: video, public repository, signed-out access and deployed-version checks are not completed or newly verified by this review.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; these client changes do not warrant migration.

**(b) Extraction:** retain Gemini plus human correction; no new live accuracy/cost evidence or Tesseract comparison was collected.

**(c) Technical Execution risk:** no required regression found. Real screen-reader/browser behavior remains unverified; N3 is an optional keyboard-focus refinement, alongside the existing demo constraints and owner-pending submission evidence.

**(d) MVP scope:** retain the approved scope; prioritize submission evidence over additional features.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 555 tests**; client **3 files / 41 tests**. |
| Additional `npm --prefix client test` | PASS: **41/41** again. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation, `smoke-dist: OK` including local socket serving. |
| Independent StrictMode/jsdom probes | **12 passed:** nine prior focus scenarios with announcement assertions, same-message retry update, valid photo detach and observation of invalid photo detach (N3). |
| `git diff --check fa68996..HEAD` | PASS. |

The invalid-photo-detach probe asserts the observed body-focus outcome; its passing result is evidence of N3, not a claim that focus continuity works in that case. Probes used synthetic data and stubbed fetch, with temporary files only under review/; those files were removed. No Gemini/live-site or other network calls, real browser/screen reader, credential/server.env reads, installations, staging, commits, pushes, publishing or deployment. Requested checks regenerated ordinary ignored artifacts. Application and existing source files were preserved; only this report remains authored.

**SHIP — both fixes reviewed at `2a67792`; no required fixes. N3 is optional. B1 remains Needs Shang before submission.**
