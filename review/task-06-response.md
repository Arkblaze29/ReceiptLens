# Task 06: response to Codex round 1

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-06-codex.md` · **Reviewed commit:** `599e39e`

Verdict received: FIX FIRST (S1, S2). Both are accepted and fixed. Neither needs Shang.

## S1: image ownership and file cleanup aren't serialised with saves. **Accepted**
Codex is right. The store queue made the JSON consistent, but `store.remove` gave up ownership of the image before the route deleted the file. A save could claim the image in that gap and then lose its file. Reset had the same gap. I reproduced both in tests before fixing them (below).

**Fix:**
- **`server/src/lib/lock.ts` (new):** a FIFO async lock. `run(task)` starts each task only after every earlier one has settled, whether it succeeded or failed. A `waiting` count lets tests wait for an exact interleaving.
- **`server/src/routes/receipts.ts`:** one `imageLock` per router covers the four routes that claim or release an image:

  | Route | Runs entirely under the lock |
  |---|---|
  | `POST /receipts` | validation, including the image-existence check, then `store.create` |
  | `PUT /receipts/:id` | validation, then `store.update` |
  | `DELETE /receipts/:id` | `store.remove`, then deleting the image file |
  | `POST /demo/reset` | `store.reset`, then listing and deleting every uploaded image |

  - A new owner can't be admitted while an earlier removal is still pending.
  - Reset now uses `Promise.allSettled`, so the lock is released only after every started removal has finished, even when one fails. The first failure is then rethrown (500).
  - Reads (`GET`) don't take the lock. The store's queue and 409 `IMAGE_IN_USE` are unchanged.
- **Test seams:** `AppDeps.receiptHooks?: { lock?, files?: { exists?, remove? } }`. These are optional and for tests only; production uses the real filesystem and a fresh lock.

**Regressions** (new `server/test/receipts-races.test.ts`). These are deterministic: file removal is held at a gate, and each test waits for an exact event, not a timeout.
1. **`DELETE` versus re-attaching the same image with `POST`.**
   - The delete is held after `store.remove`. The test waits until the save has either queued behind the lock (fixed code) or reached `store.create` (the bug), then releases the gate.
   - Expected: the delete answers 204, the save 400 `imageId: …`, and every saved receipt's image still exists.
   - Before the fix: `expected 201 to be 400`.
2. **`DELETE` versus a `PUT` that attaches the same image:** the same shape, using a spy on `store.update`. The update answers 400.
3. **Reset versus saving a scanned image.** The reset's file removal is held. Expected: the reset answers 200, the save 400, no dangling images, 4 receipts. Before the fix: `expected 201 to be 400`.
4. **A failed cleanup still waits for the rest.**
   - One removal fails with EPERM and another is pending. A task is queued on the same lock.
   - That task must not run until the pending removal has finished, and the reset answers 500.
   - With `Promise.all`, the queued task ran early (`expected false to be true`).

The race tests passed on 15 of 15 repeat runs of the file (6/6 each time).

## S2: image-send races answer 500 with an image content type. **Accepted**
Reproduced: a file removed between the existence check and `sendFile` gave a 500 with `Content-Type: image/png`.

**Fix** (`receipts.ts`, the `GET /images/:id` route):
- The image headers are no longer set before sending. `Content-Type` and `X-Content-Type-Options: nosniff` are passed through `sendFile`'s `headers` option, which applies them only once streaming starts.
- `sendFile` has an explicit callback:
  - **After headers went out:** the error is passed to `next(err)` and nothing else is written.
  - **Otherwise:** `ENOENT` or a 404 becomes the standard JSON `404 NOT_FOUND` ("No image with that id."). Anything else goes to the generic handler as a fixed 500.
- **`server/src/errors.ts`:** if `res.headersSent`, the error handler calls `next(err)` and writes nothing. Express's default handler then closes the response. Before, it would have tried to write a second JSON body.

**Regressions:**
- The file is deleted inside the existence check (an `exists` hook that removes it and returns true). Expected: 404, `Content-Type: application/json`, and exactly `{ error: { code: "NOT_FOUND", message: "No image with that id." } }`. Before the fix: `expected 500 to be 404`.
- `errorHandler` with `headersSent: true` calls `next(err)` and never `status` or `json`.
- The existing success test still checks `image/png`, `nosniff` and the exact bytes. The dev server now answers a missing image with `404 application/json; charset=utf-8`.

## Evidence
- **Suite:** `npm test` → `Test Files 14 passed (14)`, `Tests 356 passed (356)`.
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → `smoke-dist: OK (... upload, store, validate)`.
- **Lint:** `npm --prefix client run lint` → exit 0.
- **Whitespace:** `git diff --check` → clean.
- **Mutation checks.** All were killed; the files were restored byte for byte afterwards.

  | Mutant | Result |
  |---|---|
  | `POST` outside the lock | 2 failed |
  | `PUT` outside the lock | 1 failed |
  | `DELETE`'s cleanup outside the lock | 2 failed |
  | reset outside the lock | 2 failed |
  | `Promise.all` in reset | 2 failed |
  | send error not mapped to 404 | 1 failed |
  | image type set before sending | 1 failed |
  | handler ignores `headersSent` | 1 failed |
  | lock not FIFO | 4 failed |

- No Gemini calls.

## Remaining limits (documented, not defects)
- **The lock is in-process.** It's correct for the single Render instance (an accepted decision), not for several instances sharing a disk.
- **Scanning isn't under the lock.** A reset can delete a freshly scanned image before it's saved. The save then answers 400 (`imageId: no uploaded image with this id; scan the receipt again`); it never stores a dangling reference.
- **A read can still race a delete.** `GET /images` may see the image disappear mid-request; it now answers the JSON 404. If the file goes after streaming has started, the response is cut off, with no second body.
- The Task 06 summary's other limitations stand. In particular, an image replaced by a `PUT` stays on disk until reset.

## Files changed
- `server/src/lib/lock.ts` (new)
- `server/src/routes/receipts.ts`
- `server/src/errors.ts`
- `server/src/app.ts` (`receiptHooks`)
- `server/test/receipts-races.test.ts` (new)
- `NOTES.md` (Bugs fixed)
- `review/task-06-codex.md` (Codex's review, uncommitted until now)
- this response
