# Task 08 — Codex second-round review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `c79b0b3` on `main`, reviewing `git log 9c50d94..HEAD` and `git diff 9c50d94..HEAD`. The range contains the fixes (`3905186`), approved photo cleanup (`335289a`), approved client test runner/screen tests (`d91196d`) and response (`c79b0b3`). Working tree was clean at review start. Read the protocol, brief, earlier carried context, round-1 report and response including Shang's decisions, and the changed source/configuration/tests. No Gemini calls were made.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Per-ID resolution

| ID | Status | Verified evidence |
|---|---|---|
| S1 | **RESOLVED** | `createLatest` tracks request generations; beginning another request or navigating invalidates earlier completions. `runLatest` checks both success and failure. App user navigation uses `go`, scans use `runLatest`, and saves guard their success transition. The deferred helper tests cover current success, invalidated success/failure and an older scan finishing after a newer one. The new App screen tests reproduce manual-draft preservation after a late scan and new-screen preservation after a late save, with controls proving current scan/save results still navigate normally. All pass. |
| S2 | **RESOLVED** | `checkDraft` now requires `Number.isFinite(q) && q > 0`. The original 400-nines input produces a quantity error and null input; valid fractional and blank quantities still work. The committed regressions and an independent Node/tsx reproduction pass. Infinity therefore cannot reach JSON serialization through this path. |
| S3 | **RESOLVED** | `errorEnvelope` narrows the parsed body/nested error to objects and requires both code/message to be strings. Otherwise the complete fixed HTTP fallback is used. Fetch-stub tests cover the unconvertible message, malformed field types, missing/null/string errors, well-formed errors, non-JSON success/error, network rejection and 204. An independent reproduction of the original malicious-shaped message now returns ApiFailure with `HTTP_500` and a string message. |

No new client regression found. Navigation invalidation covers the masthead, manual-entry links, Cancel and Scan another. Starting a later scan also invalidates an earlier one, rather than relying on completion order. Save errors still return to the submitting form's handler. These guards control view updates; they do not claim to cancel an already-sent server operation. Existing currency selection, warning display, unpriced-row handling, optional-money nulls, literal text rendering and photo-error recovery are unchanged.

## Approved addition: abandoned-photo cleanup

Shang explicitly approved this addition; no further approval is requested.

- **Selection and age:** `sweepAbandonedPhotos` only considers regular files with the established server-generated image-ID shape, excludes every image referenced by the saved-receipt snapshot, and removes unreferenced files with `mtimeMs <= now - PHOTO_MAX_AGE_MS`. The constant is exactly one hour. The boundary tests pass for deletion at 60:00 and retention at 59:59; old saved images, unrelated names and a missing uploads directory are also covered.
- **Ownership safety:** the lock covers enumeration, the store snapshot, age checks and removals. `index.ts` creates one image lock and passes that exact instance both to `receiptHooks.lock` for the save/update/delete/reset routes and to the sweeper. A save cannot claim an image during its deletion. The gated regression explicitly waits for a save to start inside the lock, confirms the sweep queues behind it, and checks that the newly attached image survives. The prior Task 06 lifecycle tests also remain green.
- **Scheduling:** cleanup runs at startup and every ten minutes; the timer is unref'd and the returned stop function clears the interval. As recorded in the response, removal is normally at the first sweep after the one-hour age threshold (roughly 60–70 minutes), not an exact per-file 60-minute timer. Saved images are retained. Failures are handled by the scheduler, with code-only diagnostics and later runs still scheduled; tests cover failure logging and recovery of the schedule.
- **Integration:** the real entry point's shared-lock wiring is present, and the stock-Node build smoke imports/runs compiled sweep code against a temporary store/missing uploads folder. This review did not start the real entry point or delete real uploads.

No new defect found in this addition. The previously accepted single-instance, shared-demo and ephemeral-storage limitations remain in force. An unsaved image removed by cleanup follows the existing missing-image validation/recovery path rather than creating a saved dangling reference.

## Approved addition: client test runner and screen coverage

Shang's recorded approval covers the new dev dependencies. Manifest/lockfile inspection confirms Vitest 5.1.2, jsdom 31.0.1 and React Testing Library 16.3.3 resolutions, with the testing packages in client devDependencies. No additional installation was performed during this review.

`client/vitest.config.ts` uses the React plugin, jsdom and the scoped `test/**/*.test.tsx` include, with shared-source access. Root `npm test` runs the server suite and then the client suite. The client app tsconfig includes the screen tests, and the Node config includes the new Vitest configuration; the production build type-checks them successfully while Vite bundles the app entry, not the test runner.

The four App tests exercise the real component/API path with deferred stubbed fetch responses and DOM input events, plus current-response controls. They assert the heading and typed shop remain intact after releasing stale work. Helper/API/form tests remain in the existing server suite as documented. This is relevant screen coverage of S1, not a claim of complete browser, camera, layout or every save-error interaction coverage. No real API request or Gemini call is needed by these tests.

## Review focus and second opinions

The round-1 counterexamples are now covered by focused automated regressions. The independently rerun overflow, malformed-envelope and invalidated-result probes also pass. The two additions follow Shang's decisions and preserve the earlier image-lock and API error contracts. No new required fix found in the reviewed range.

**(a) Storage:** retain the accepted JSON demo store; the cleanup reuses its existing image-ownership synchronization without a migration.

**(b) Extraction:** retain Gemini and its injected boundary; this review adds no live accuracy, cost or quota claim. Abandoned outputs now have the approved retention policy.

**(c) Technical Execution risk:** S1–S3 are resolved, and the screen tests strengthen correction-flow evidence. Preserve the outstanding Task 09 dashboard requirements and Task 10 deployment/proxy verification.

**(d) MVP scope:** keep the agreed scope and correction UX priority; the explicitly approved test/cleanup additions are within this round. CSV remains optional after core verification.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server 19 files / 443 tests, then client 1 file / 4 screen tests |
| `npm run build` | PASS: client type-check/build and server compilation/smoke, including compiled sweep |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| `npm --prefix client run lint` | PASS, exit 0 |
| Independent Node/tsx counterexamples | PASS: overflowing quantity blocked, malformed error becomes HTTP_500 ApiFailure, invalidated deferred result is ignored |
| `git diff --check 9c50d94..HEAD` | PASS |

No Gemini/external network calls, real-server entry-point execution, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. The test suites use mocked transport and synthetic/temp data. Builds regenerated ignored artifacts. No new browser/camera session was run; the screen tests were independently executed. Only this report was authored under `review/`.

**SHIP — Task 08 S1–S3 and Shang's approved additions are verified at `c79b0b3`; no required fixes. Task 09 may start.**
