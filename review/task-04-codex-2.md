# Task 04 — Codex second-round review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `e49e8c13f13c6a12cf21f3357bedaba478ed263e` on `main`, compared with `975fb74`. Working tree was clean at review start. Read the protocol, brief, round-1 report and response, and reviewed the committed source/test/documentation changes. The response's pre-commit wording is historical.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## S1 — RESOLVED: ownership, cleanup and fixed server errors

`writeNewFile` acquires ownership through `open(file, "wx")` outside the cleanup block (`server/src/lib/upload.ts:51–64`). If creation fails, including `EEXIST`, no handle is acquired and no removal is attempted. Existing content is preserved. `saveImage` still validates the ID through `imagePath` before creating the directory or writing (`:68–72`); the route now uses this helper (`server/src/routes/scan.ts:78`).

After creation, a write failure attempts handle closure before removing the request's file. A close failure also removes the file and propagates the original error. The code tracks whether close has been attempted and avoids a second close after a close rejection. Inspected the running Node runtime's built-in `FileHandle.close` implementation: it invalidates its public descriptor as closing begins; blindly retrying a close is not a remedy required here.

The new fault tests cover partial writes, close errors, collisions, missing directories, removal failure, route-level write/directory failure and success. Independent probes against compiled code additionally confirmed:

- A write failure after 8 bytes and a close failure after the full write both leave the directory empty, call close once, leave the real handle's `fd` at `-1`, and return exactly `500 { error: { code: "INTERNAL", message: "Something went wrong on the server." } }`.
- `EEXIST` preserves the earlier file's contents and acquires no handle.

The close-error probes release the real handle and then inject `EIO`; physical disk/OS close faults were not induced. No application path was found that abandons an acquired handle without attempting close. If the filesystem also refuses removal, the helper logs a fixed diagnostic with the basename and rethrows the original error. The committed regression test and response disclose that unavoidable cleanup limitation; an unconditional disk-cleanliness guarantee is not claimed.

## S2 — RESOLVED: both limiters precede body parsing

`server/src/app.ts` mounts the scan router before `express.json`. Within the POST route, both minute/day limiters remain before multer, sniffing and scanner invocation. Non-multipart scan requests terminate with `NO_FILE` without passing into the global JSON parser. Other API routes still reach that parser and the existing error handler.

The new regression checks malformed/oversized JSON, a later blocked JSON request and PNG upload, health, and another route's malformed JSON. Independent probes exercised minute and daily limits separately (2/minute with a higher daily limit, then 2/day with a higher minute limit). In both cases:

- Malformed JSON returned `400 NO_FILE`, showing it was not JSON-parsed.
- A 2 MB non-multipart JSON request consumed the second allowance; the client observed `ECONNRESET` on this run.
- The following malformed JSON request returned `429 SCAN_LIMIT`; the injected scanner was never called.
- `/api/nope` retained `400 BAD_JSON` for malformed JSON and `413 PAYLOAD_TOO_LARGE` for oversized JSON; health returned 200.

**Connection-reset assessment:** acceptable for this multipart-only endpoint rejecting an invalid body type before reading it. A client still sending a large rejected body may lose the connection before it can receive the JSON error; this does not indicate successful scanning or bypass the limiter. It is not a guarantee that every invalid-body client will receive a structured response. The committed multipart oversize test still receives `413 FILE_TOO_LARGE`, and the valid multipart success/error tests still pass. No additional draining/buffering change is required for this task.

## Other review-focus and regression checks

The image-ID generation/validation, sniffed MIME handling, Singapore date, ScanError HTTP mappings, nullable extraction currency and ScanResult shape are unchanged. The scan route continues to persist only after successful normalization and readability checks. No new regression found in the reviewed increment. Prior proxy-trust conditions remain carried to Task 10; this fix does not establish Render's actual ingress/header behavior. The original directory-discovery and verify-form contract answers remain unchanged.

## Second-opinion answers

**(a) Storage:** keep the accepted JSON demo store and ephemeral/shared-demo limitations; image persistence cleanup now addresses the demonstrated defect without changing storage design.

**(b) Extraction:** keep Gemini and the injected scanner boundary; live schema acceptance, accuracy, account access, cost and quota remain Task 5 evidence gaps.

**(c) Technical Execution risk:** S1/S2 are resolved; the remaining checks are real receipt/failure evaluation in Task 5 and proxy/ingress verification in Task 10, not a demonstrated need for an architecture change.

**(d) MVP scope:** keep the agreed MVP; CSV remains optional after core verification, funded by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 10 files, 239 tests |
| `npm run build` | PASS: client/server build and stock-Node shared/Gemini/app/upload smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module probes via Node stdin | PASS: write/close cleanup and descriptor state, fixed route 500s, EEXIST preservation, minute/day ordering, wrong-body reset/counting, other-route JSON errors and health |
| `git diff --check 975fb74 HEAD` | PASS |

All independent requests used an explicitly injected scanner; the real entry point was not started. No request could reach Gemini. No Gemini calls, external network calls, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Builds regenerated ignored artifacts. Probe files/directories under `review/` were removed; only this report remains authored. Real disk faults, deployment and live Gemini behavior remain unverified.

**SHIP — Task 04 S1/S2 are resolved at `e49e8c1`; no new required fixes. Task 05 may start.**
