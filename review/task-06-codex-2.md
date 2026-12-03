# Task 06 — Codex second-round review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `bf50ff16c0c65f16ad7b1b4bf5237c58f168cb88` on `main`, compared with `599e39e`. Working tree was clean at review start. Read the protocol, brief, round-1 report/response, and committed source/tests. No Gemini calls were made.

## Ranked findings

**Blocker:** none.

### S2 — Should fix, partially resolved: staged image headers survive an open-time error

**Location:** `server/src/routes/receipts.ts:144–149`, GET `/images/:id`, the `sendFile` options/error callback.

The new callback maps missing files to 404 and correctly delegates errors after headers are sent. However, moving image headers into `sendFile`'s `headers` option does **not** defer them until the first byte is streamed. In the installed Express/send implementation, the `headers` event applies those options after send's internal stat but **before** `fs.createReadStream` opens the file. Thus `res.headersSent` can still be false while `Content-Type: image/png` and other representation headers have already been staged.

Independently forced the file to disappear immediately before `createReadStream`, after both successful existence/stat checks. The response was now correctly status **404**, but still had **`Content-Type: image/png; charset=utf-8`**, with the body `{"error":{"code":"NOT_FOUND","message":"No image with that id."}}`. A client can still interpret the JSON as image/binary data. This is the remaining part of S2, not a reopening of the resolved lifecycle finding.

**Concrete fix:** in the sendFile error callback, when headers have not been sent, clear/reset staged image representation headers before forwarding the mapped error. Ensure the resulting 404 or generic 500 is JSON, with no stale image length/range/cache validators; preserve the existing headersSent delegation. Add a deterministic regression for failure after send's stat/header setup but before opening/reading the stream, asserting JSON content type and the exact 404 body. Also cover a non-ENOENT pre-first-byte stream/open failure returning the safe JSON 500. Do not rely solely on deleting the file in the route's `exists` hook: that exercises an earlier point where send has not yet staged its headers.

**Nice to have:** none separately raised.

## Per-ID resolution and requested checks

### S1 — RESOLVED: shared FIFO lifecycle guard

One `imageLock` is created per receipts router and shared by POST, PUT, DELETE and reset. POST/PUT run `validBody`, including image-existence validation, inside the guard before the store mutation. DELETE retains the guard through file removal. Reset retains it through directory enumeration and every started removal. The store's JSON queue and 409 ownership check remain unchanged.

`createLock` chains the entire task promise onto one tail, recovers the tail after rejection, and starts later tasks in call order. Independent probes confirmed FIFO ordering and recovery after failure. The actual guarded DELETE/reattachment interleaving now makes the save wait and reject with 400 after the image is removed. A negative control using the existing test hook to bypass the lock returned 201, demonstrating the regression's expected-status assertion rejects the original behavior. No repository source was mutated for this control.

Reset uses `Promise.allSettled` and checks for a rejection only after the complete result array is available. The async removal wrapper converts synchronous hook throws into rejected promises as well. It therefore waits for every removal on failure before the lock releases. The committed failure test pins this with one failed removal, another gated removal and a later task queued on the same lock.

### S2 — partial resolution and error-handler guard

The existing missing-file-after-`exists` regression now passes with the exact JSON 404: this covers disappearance **before send's own stat**. The headersSent guard in `errorHandler` correctly calls next and returns without status/body writes; its direct regression passes. Normal image MIME/nosniff/bytes tests still pass. The later open-time failure above remains uncovered and still has the wrong content type.

### Race-test quality

`server/test/receipts-races.test.ts` controls the critical interleavings with deferred gates, rather than hoping two requests overlap during a fixed sleep. The three attachment races wait until cleanup has started and then until the competing POST/PUT has queued or reached the store; their 400/no-dangling assertions distinguish the guarded and unguarded behavior. `vi.waitFor` is bounded polling for an explicit observable state, not a timing assumption about when cleanup finishes. The allSettled test gates the slow removal and checks the following lock task's observed completion state. These tests meaningfully exercise S1; the response also records mutation failures for bypassed guards/allSettled, which were not all rerun independently here.

The S2 test is deterministic and rejects the original eager-header/status bug, but covers only one disappearance point. Add the later-point coverage described above. The direct error-handler test verifies the headersSent branch itself, rather than claiming a full network-disconnect simulation.

## Regression assessment and second opinions

No other new defect found in the reviewed increment. Keeping reads outside the lifecycle lock is reasonable; they can observe a legitimate missing/cut-off image and need correct send error handling. Scans outside the lock can lose an unsaved image to reset, after which save rejects; that is the disclosed behavior, not a stored dangling reference. Single-instance locking, shared-demo access, old-image orphans on PUT, currency requirements and privacy decisions remain accepted.

**(a) Storage:** keep the JSON demo store; the lifecycle lock addresses the demonstrated cross-resource race without a storage migration.

**(b) Extraction:** keep Gemini and the injected scanner boundary; this increment supplies no new live-model evidence.

**(c) Technical Execution risk:** S1 is resolved; finish S2's unsent-header cleanup so image errors consistently honor the JSON API contract.

**(d) MVP scope:** keep the agreed scope and correction UX priority; CSV remains optional after core verification, funded by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 14 files, 356 tests |
| `npm run build` | PASS: client/server build and stock-Node shared/Gemini/app/upload/store/validate smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module/HTTP probes | Guarded reattachment rejects; bypass-lock negative control reproduces 201; FIFO/rejection recovery pass; later send/open race reproduces S2's remaining image content type |
| Installed Express/send source inspection | Confirms response header setup precedes read-stream creation/open |
| `git diff --check 599e39e HEAD` | PASS |

All independent HTTP requests used an app with an injected scanner that throws if called. No real entry point was started and no request could reach Gemini. No Gemini/external network calls, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Builds regenerated ignored artifacts. Temporary synthetic probes under `review/` were removed; only this report remains authored.

**FIX FIRST — S1 is resolved at `bf50ff1`; finish S2 by clearing staged image headers on pre-first-byte send errors and add the later-race regression before Task 07.**
