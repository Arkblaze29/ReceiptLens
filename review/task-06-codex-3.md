# Task 06 — Codex third-round review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `5f859b83e37eb8f7f8fbe6363dd3841424c33253` on `main`, compared with `bf50ff1`. Working tree was clean at review start. Read the protocol, brief, both earlier Task 06 reviews/responses, and the committed source/test/notes changes. No Gemini calls were made.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Per-ID resolution

### S2 — RESOLVED: unsent image headers are cleared before JSON errors

`STAGED_IMAGE_HEADERS` (`server/src/routes/receipts.ts:19–22`) covers the image content type/length/range, accept-ranges, cache control, last-modified, ETag and nosniff headers. On a sendFile error, the callback first delegates immediately if headers have already been sent. Otherwise it removes the staged headers before forwarding the mapped error (`:152–159`). ENOENT/status 404 becomes the standard image 404; other errors reach the fixed generic 500 response. JSON can now set its own representation headers without stale image metadata.

Independent probes stubbed `fs.createReadStream` after the real route/send stat checks, with a Range request to stage `Content-Range` as well as normal image headers:

- Deleting the file immediately before the real open produced the exact JSON `404 NOT_FOUND`.
- A synthetic EACCES stream/open failure produced JSON `500 INTERNAL`, with the synthetic detail absent.
- Both had JSON content type, correct JSON body length, and no stale content-range, accept-ranges, cache-control, last-modified or nosniff header.
- A normal image still returned 200 with nosniff and the original bytes.

**Negative control:** using an isolated test app's response hook to suppress staged-header removal reproduced the wrong `image/png` content type and stale `Content-Range`. The new content-type/header assertions would reject that response. This control changed no repository source; it is distinct from Claude's reported source-mutation runs.

The route's headersSent branch precedes cleanup and is unchanged. The shared error handler's early next/return guard is also unchanged, so neither path attempts header removal or a second JSON body after streaming begins. The new partial-stream test and existing direct error-handler test pass.

### S1 — remains RESOLVED

The FIFO lock implementation, its shared use around POST/PUT/DELETE/reset, the image-existence checks inside that lock, and reset's `Promise.allSettled` cleanup are untouched by this increment. The four deterministic lifecycle/failed-cleanup regressions still pass. No change was found that releases ownership/cleanup protection early or alters the store's queue/409 rule.

## Test quality and regression assessment

The two new pre-first-byte tests fail the open/stream creation itself: `failAtOpen` stubs `fs.createReadStream` exactly once, after send's successful stat and staged-header setup. The ENOENT variant removes the file and invokes the real reader; the other returns a reader that fails with EACCES. They assert the stub was used once, JSON content type, absent image/cache headers and the exact 404/fixed 500 bodies. These checks distinguish the previous implementation from the fix and cover the later race that the earlier `exists`-hook test missed.

The partial-stream test supplies initial bytes and then EIO, checking for a truncated/closed response instead of a new error body. The direct error-handler test separately asserts delegation without status/json writes when headersSent is true. Existing success, early disappearance, traversal and scan/save/image/delete tests remain green. No new regression found in the reviewed increment.

The NOTES explanation now accurately distinguishes staged headers from bytes actually sent. Prior accepted single-instance/shared-demo limits, image orphans after replacement, possible loss of an unsaved scan to reset, and deployment/proxy verification remain unchanged. This review does not claim Linux runtime testing, a live deployment check or new model-accuracy evidence.

## Second-opinion answers

**(a) Storage:** retain the accepted JSON demo store; lifecycle consistency and image-send error handling are now addressed without a migration.

**(b) Extraction:** retain Gemini and its injected scanner boundary; this increment adds no live-model evidence or cost claim.

**(c) Technical Execution risk:** S1/S2 are resolved; prioritize the planned stats/correction flow and outstanding deployment/proxy checks.

**(d) MVP scope:** keep the agreed scope and correction UX priority; CSV remains optional after core verification, funded by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 14 files, 359 tests |
| `npm run build` | PASS: client/server build and stock-Node shared/Gemini/app/upload/store/validate smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module/HTTP probes | PASS: open-time ENOENT/EACCES JSON errors with Range headers staged, cleanup-bypass negative control, and unchanged image success |
| `git diff --check bf50ff1 HEAD` | PASS |

Every independent request used an app with an injected scanner that throws if called. No real entry point was started and no request could reach Gemini. No Gemini/external network calls, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Builds regenerated ignored artifacts. Temporary synthetic probe files/directories under `review/` were removed; only this report remains authored.

**SHIP — Task 06 S1/S2 are resolved at `5f859b8`; no new required fixes. Task 07 may start.**
