# Task 08 — Codex review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `9c50d944c76aae35579d1bbfed1917b50c543f55` on `main`, compared with `301b308`. Working tree was clean at review start. Read the protocol, brief, earlier responses/carried decisions (especially Task 07), Task 08 summary and listed files, and reviewed the committed increment. Applied the React review skill within repository conventions. No Gemini calls were made.

## Ranked findings

**Blocker:** none.

### S1 — Should fix: a late scan response replaces a new draft after navigation

**Location:** `client/src/App.tsx:30–39,50–51,57`.

The masthead remains usable while scanning, but the pending scan unconditionally calls `setView` when it resolves or rejects. It has no request identity or invalidation when the user leaves. Independently reproduced in the browser against the committed production client and an isolated synthetic API: start a scan, click ReceiptLens, enter a manual receipt with shop `New manual work` and amount 12.00, then release the earlier scan response. The app switched to `Check what was read`, replaced the manual shop/amount with the synthetic scan, and lost the new draft. Overlapping scans can likewise let an older response control the current view.

**Concrete fix:** invalidate pending scan completions when navigating away or starting another scan, and apply success/failure updates only for the current request/view. An AbortController can supplement this, but stale-result checks are still needed; alternatively prevent leaving the pending scan if that is the chosen interaction. Centralize navigation so masthead/manual/cancel paths cannot omit invalidation. Add a deferred-response UI regression proving a previous scan cannot replace a manual draft or a newer scan. Use mocked transport, not Gemini.

### S2 — Should fix: an overflowing quantity passes validation and is silently saved as null

**Location:** `client/src/lib/receiptForm.ts:124–127`.

`Number(it.quantity)` can be Infinity, and `Infinity > 0` passes. The quantity input has no length bound. Independently passed 400 consecutive `9` digits with an otherwise valid draft: `errors` was empty, `input` was non-null, and its quantity was Infinity. `receiptInputSchema` rejects that value, but the actual JSON transport converts Infinity to null, which the server accepts. The user's entered value is therefore silently discarded instead of marked invalid.

**Concrete fix:** require a finite positive quantity before returning input, matching the server and scan normalizer. Add a regression for numeric overflow that produces an inline quantity error and null input; retain the valid fractional/blank cases. No monetary or quantity inference is needed.

### S3 — Should fix: malformed JSON error fields can escape as a raw TypeError

**Location:** `client/src/lib/api.ts:24–27`.

The cast to `ApiError` does not validate the parsed response. An error object with non-string code/message values is treated as valid rather than taking the fixed HTTP fallback. Independently stubbed fetch with status 500 and JSON `{"error":{"code":5,"message":{"toString":null,"valueOf":null}}}`: `api.health()` rejected with a raw `TypeError: Cannot convert object to primitive value`, not ApiFailure. More ordinary object-valued messages are coerced to `[object Object]`. This contradicts the helper's stated malformed-error-body contract and makes the upcoming consumers unable to rely on string code/message fields. It is not a claim that the current Express handlers generate this payload.

**Concrete fix:** narrow the parsed error envelope and require string code/message fields before constructing ApiFailure from them; otherwise use `HTTP_<status>` and the fixed status message. Add fetch-stub tests for wrong JSON error types, non-JSON error/success responses, network rejection and 204. These can run in the existing server Vitest suite just like the pure form tests, without a new dependency or live API call.

**Nice to have:** none separately raised.

## Carried Task 08 requirements

| Requirement | Assessment |
|---|---|
| Unclear currency starts blank/highlighted and blocks Save | Implemented: `draftFromScan` uses an empty string, checkDraft rejects it, and Field marks it. Independently observed the blank picker/error and disabled Save with a synthetic null-currency scan. Choosing MYR preserved MYR totals notes. |
| Date and items can be corrected | Native date input, editable item fields, per-row removal and adding rows are present. Stable item keys preserve row identity. S1 must prevent unrelated late responses from discarding correction work. |
| Scan warnings, including ambiguous-repeat warnings, are shown | Rendered as React text above the form. Grouping retains each distinct message and shows repeated counts; independently observed `(×2)`. No filtering suppresses the carried repeat warning. |
| Clear 409 IMAGE_IN_USE / 400 imageId messages and recovery | Both code paths are present. Browser-tested a synthetic 409: the explanatory message appeared; Save without the photo cleared the attachment, and a subsequent Save succeeded. The 400 branch uses the same photo-problem handling with a missing-photo message; that exact branch was checked in source, not separately browser-triggered here. |
| Unknown item amounts must be filled or rows removed | Implemented: blank required amounts block Save; bulk removal drops blank rows only, retaining typed invalid amounts. Browser-tested removing a null-price row before saving. |
| Optional blank money stays null | Implemented with the shared optional parser, covered by tests. The UI labels receipt totals/subtotal/tax optional and explains that a blank total is excluded from spending. |
| Privacy/shared demo and literal rendering | DemoNotice appears outside the view switch; camera/file controls and preview are present. React text interpolation is used for receipt fields/messages. Independently observed literal `<b>Fictional Shop</b>` on the saved view. Server-side card-digit stripping remains authoritative and unchanged. |

The carried behaviors are represented; S1/S2 are remaining correctness gaps rather than requests to change accepted currency, optional-total, privacy or category decisions. Task 09 dashboard counters/explicit ranges and Task 10 deployment/proxy checks remain later work.

## Review focus answers

1. **Client/server validation parity:** the normal fixture produces server-valid input and required/null money behavior agrees. S2 is a concrete non-null-input counterexample. The server still validates independently. Date/category/image/text constraints should continue to be checked at the server boundary; the input controls constrain normal user category/image choices.

2. **Unedited scan round-trip:** the committed tests verify ordinary valid scanned cents, null optional values, signed adjustments and category/image propagation. No monetary recalculation is performed. A null currency or unpriced row deliberately blocks saving until corrected; blank strings normalize back to null. These are required behaviors, not lost values. Text is trimmed and payment digits are removed on save by the accepted server policy. S1 is the demonstrated cross-request loss of an otherwise valid user's draft.

3. **Photo errors:** classification uses IMAGE_IN_USE or VALIDATION_ERROR with the `imageId:` prefix, matching the server. Detachment changes the next payload's imageId to null without altering the other fields. The button prepares that next save rather than submitting automatically; the synthetic browser recovery succeeded after pressing Save receipt. The previous error remains displayed until the next attempt, but does not block recovery.

4. **API failures:** network rejection, non-JSON error bodies and non-JSON success bodies have fixed fallback handling; independent stubs confirmed HTML 502 → HTTP_502 and non-JSON 200 → BAD_RESPONSE. S3 covers malformed JSON error field types. The client intentionally displays valid server error messages as text; existing server handlers supply safe messages. No client-side secret or HTML execution path was found.

## Browser/verification scope

Used the built committed client on a separate loopback HTTP server with only synthetic scan/save/image endpoints. Every scan response was a controlled fixture; the server had no real scanner, backend proxy or persistence. The uploaded image was the committed fictional adversarial receipt. This allowed deferred-result and 409 recovery checks without Gemini, real receipt data or changes to the real demo store. The temporary browser tab was closed and the synthetic server stopped afterward. Independent physical-camera/mobile-device testing was not performed; the summary's earlier 375 px/live observations remain attributed to Claude/Shang.

## Second-opinion answers

**(a) Storage:** retain the accepted JSON demo store; the findings concern client state and boundary validation, not a storage migration.

**(b) Extraction:** retain Gemini and its injected boundary; correction UX remains necessary for the recorded date/promo limitations, and no live accuracy/cost claim was added here.

**(c) Technical Execution risk:** losing manual corrections to an obsolete scan and accepting an unrepresentable quantity undermine the verify flow. Fix S1–S3 before building more consumers on it.

**(d) MVP scope:** keep the agreed scope; prioritize reliable correction/save behavior over decorative additions. CSV remains optional after core verification.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 16 files, 418 tests |
| `npm run build` | PASS: client/server build and existing stock-Node smoke checks |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| `npm --prefix client run lint` | PASS, exit 0 |
| Independent Node/tsx probes | Reproduced S2/S3; confirmed non-JSON error/success fallback behavior |
| Synthetic browser checks | Reproduced S1; verified null currency/unpriced-row blocking, warning grouping, MYR notes, 409 detachment/save recovery, literal text and shared notice |
| `git diff --check HEAD^ HEAD` | PASS |

No Gemini or external network calls, real-server entry-point execution, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Builds regenerated ignored artifacts. Only this report was authored under `review/`.

**FIX FIRST — address S1 (stale scan completion), S2 (finite quantity validation) and S3 (malformed error envelopes), then commit fixes/response for re-review before Task 09.**
