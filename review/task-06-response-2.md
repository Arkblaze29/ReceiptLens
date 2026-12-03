# Task 06: response to Codex round 2

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-06-codex-2.md` · **Reviewed commit:** `bf50ff1`

Verdict received: FIX FIRST. S1 is RESOLVED; S2 is partially resolved. The remainder of S2 is accepted and fixed. Nothing needs Shang.

## S1: RESOLVED. Acknowledged, unchanged
The image lock over `POST`, `PUT`, `DELETE` and reset, including validation and file cleanup, is untouched this round. So are the `allSettled` reset and `lib/lock.ts`. Their race tests still pass: 15 of 15 repeat runs of the file passed all 9 tests, which now include this round's 3 new ones.

## S2 (remainder): staged image headers survive an open-time error. **Accepted**
Codex is right, and my round-1 comment ("headers are set only when sending starts") was wrong. In `send` 1.2.1, the `headers` option is applied in the `headers` event:
- after `send`'s own stat (`node_modules/send/index.js:739`);
- before `fs.createReadStream` opens the file (`:680`).

An open-time error reaches `onStatError` (`:310`) with `headersSent` still false and `Content-Type: image/png` staged. `send` also stages `Last-Modified`, `Cache-Control`, `Accept-Ranges` and `Content-Length`. `res.json` sets a JSON content type only when none is set yet, so the 404 body went out labelled `image/png`.

**Fix** (`server/src/routes/receipts.ts`):
- In the `sendFile` callback, when `res.headersSent` is false, every header `send` may have staged is removed before the mapped error is forwarded (`STAGED_IMAGE_HEADERS`): `Content-Type`, `Content-Length`, `Content-Range`, `Accept-Ranges`, `Cache-Control`, `Last-Modified`, `ETag` and `X-Content-Type-Options`.
- The error then answers as plain JSON:
  - the 404 for `ENOENT` or a 404;
  - otherwise the fixed 500.
- The `headersSent` path is unchanged: `next(err)`, no header changes and no second body.

**Regressions** (`server/test/receipts-races.test.ts`). The failure is forced at Codex's exact point by stubbing `fs.createReadStream` once: `send` calls it after its stat and after applying the staged headers. Each test asserts the stub was called exactly once.
1. **The file vanishes at open.** The stub deletes the file, then opens it for real (`ENOENT`).
   - Expected: 404, `Content-Type: application/json`, exactly `{ error: { code: "NOT_FOUND", message: "No image with that id." } }`, and none of `last-modified`, `accept-ranges`, `cache-control`, `content-range` or `x-content-type-options`.
   - Before the fix: failed (`last-modified: expected 'Thu, 03 Dec 2026 …' to be undefined`).
2. **Another open failure.** The stub returns a stream that fails with `EACCES` and a fictional detail.
   - Expected: the fixed JSON 500 (`INTERNAL_ERROR_BODY`), the detail absent, and the same header assertions.
   - Before the fix: failed in the same way.
3. **A failure after the first bytes went out** (added for coverage of the `headersSent` branch in the route). The stub streams 8 bytes and then fails with `EIO`.
   - Expected: the response is cut short (the connection closes, or a 200 with fewer bytes than the file), never a JSON error after a 200 had begun. No exception is raised.
   - Without the route's `headersSent` guard, this test fails, because `removeHeader` throws once headers are out.

The existing tests still pass: success (`image/png`, `nosniff`, exact bytes), the missing-after-`exists` 404, and `errorHandler` with `headersSent`.

## Evidence
- **Suite:** `npm test` → `Test Files 14 passed (14)`, `Tests 359 passed (359)`.
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → `smoke-dist: OK (... upload, store, validate)`.
- **Lint:** `npm --prefix client run lint` → exit 0.
- **Whitespace:** `git diff --check` → clean.
- **Determinism:** `receipts-races.test.ts` was run 15 times: `15 × Tests 9 passed (9)`.
- **Mutation checks.** All were killed; the file was restored byte for byte afterwards.

  | Mutant | Result |
  |---|---|
  | no header cleanup | 2 failed |
  | `Content-Type` not cleared | 2 failed |
  | cache validators and `nosniff` not cleared | 2 failed |
  | open-time `ENOENT` not mapped to 404 | 2 failed |
  | route's `headersSent` guard removed | 1 failed |

- No Gemini calls.

## Files changed
- `server/src/routes/receipts.ts` (`STAGED_IMAGE_HEADERS` and its cleanup)
- `server/test/receipts-races.test.ts` (3 tests)
- `NOTES.md` (the S2 entry, corrected)
- `review/task-06-codex-2.md` (Codex's review, uncommitted until now)
- this response
