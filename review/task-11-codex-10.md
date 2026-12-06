# Task 11 — Codex round-10 review

**Date:** 7 Dec 2026 (Asia/Singapore). **Committed state:** `9f93d17ba27b96cd948357baeec4dc254d5c8871` on `main`. Reviewed `git show HEAD` and `git diff HEAD~1..HEAD`, including the N4 implementation, regression, count updates and NOTES wording.

Read the review protocol, Codex brief and preceding Task 11 summaries/reviews/responses through round 9. `review/task-11-response-9.md` supplies this increment's implementation/verification description; no separate summary was expected. The working tree was clean at review start. Earlier accepted decisions remain closed and B1 remains Needs Shang.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## N4 — RESOLVED: focused photo disclosure hands focus to the receipt heading

**Sources:** `client/src/components/ReceiptDetail.tsx:25,54–56,61–73`; `client/test/Receipts.test.tsx` N4 regression.

The image error handler finds its own nearest details element and checks whether it contains the document's active element. Only then does it focus the persistent receipt heading, before setting `photoMissing` and removing the disclosure. This prevents the focused summary from disappearing into body focus without changing the fallback rendering.

The h1 ref points to the current detail heading; `tabIndex={-1}` makes it programmatically focusable without adding a sequential Tab stop or causing initial autofocus. App already assigned the same value when entering this view. The existing delete-confirm effect depends on `confirming`, not `photoMissing`, and does not override the photo-error target.

The committed test explicitly focuses the summary, verifies that precondition, fires the image error and requires both fallback text and heading focus. It directly covers the reproduction reported as N4. The complete suites pass.

## Focus-condition and branch checks

### Can the contains check take unrelated focus?

No such path was found in the current component. The check is scoped to the details surrounding the failing image, not a document-wide disclosure selector. It cannot match Back, Delete, the heading, body or a control elsewhere in the page. `contains(null)` is false, and the optional closest lookup also safely skips focus if no ancestor exists. Membership is checked synchronously immediately before the focus move; no asynchronous work occurs between checking and focusing.

Moving focus from any actual descendant is appropriate because that entire subtree is about to be removed. This includes the summary and any focusable content within an open panel. It does not move focus merely because the panel is open.

### Previously untested branches

Ran **eight independent StrictMode/jsdom cases**:

| Active element when the image fails | Observed result |
|---|---|
| Summary, closed details | Receipt heading focused once; fallback text appears. |
| Summary, open details | Same recovery. |
| Image inside open panel | Same recovery; focused descendant does not disappear to body. |
| All receipts button | Its focus preserved; heading focus not called. |
| Delete button | Its focus preserved; heading focus not called. |
| Receipt heading | Existing focus preserved without another focus call. |
| Body | Body left alone; no automatic heading focus. |
| Synthetic null activeElement | No focus move or exception; fallback still renders. |

The current panel contains only an ordinary, non-tabbable image. The panel-descendant probe temporarily assigned that image tabindex 0 in the test DOM to establish a real focused-descendant precondition; it does not claim the shipping UI normally tabs to the image. The null case used a mocked document getter. These probes verify the containment logic and focus outcome, not native screen-reader/image-focus behavior in every browser.

All cases also confirmed no initial focus move from introducing the negative tabindex, removal of the old disclosure and preservation of the fallback message. No new focus-stealing or lifecycle regression was found.

## Documentation and regression scope

- README/Devpost correctly state **555 server tests / 23 files** and **48 client tests / 3 files**: **603 total**, still “over 580.”
- NOTES adds the receipt-heading recovery for the disappearing photo disclosure. Source and response make its important condition explicit: focus transfers only if the disappearing subtree held it.
- Image URL handling, fallback text and saved data are unchanged. This does not alter receipt CRUD, delete confirmation, scan announcements, validation, money or prior focus fixes.
- The response's implementation description matches the committed change. Its original lack of interaction coverage for outside/open-panel focus is supplemented by the probes above; no claim of real-browser/screen-reader verification is added.
- B1 remains **Needs Shang**. Video, public repository, signed-out access and deployed-version checks are not complete or newly verified here.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; this fix provides no reason to migrate.

**(b) Extraction:** retain Gemini plus human correction; no new live accuracy/cost evidence or Tesseract comparison was collected.

**(c) Technical Execution risk:** no new required defect; native browser/screen-reader behavior and existing owner-pending submission evidence remain unverified here. No score prediction.

**(d) MVP scope:** retain the approved scope and prioritize submission evidence over additional features.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 555 tests**; client **3 files / 48 tests**. |
| Additional `npm --prefix client test` | PASS: **48/48** again. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation, `smoke-dist: OK` including local socket serving. |
| Independent StrictMode/jsdom branch probes | **8/8 PASS**, with qualifications above for panel-image and null focus. |
| `git diff --check HEAD~1..HEAD` | PASS. |

Temporary probes/configuration were created only under review/ and removed. Requested checks regenerated ordinary ignored artifacts. No application/existing source edits, real browser/screen reader, Gemini/live-site or other network calls, credential/server/.env reads, installations, staging, commits, pushes, publishing or deployment. Only this round-10 report remains authored.

**SHIP — N4 is resolved at `9f93d17`; no new findings or required fixes. B1 remains Needs Shang before submission.**
