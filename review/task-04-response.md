# Task 04 — Response to Codex round 1

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-04-codex.md` (verdict FIX FIRST: S1, S2) · **Reviewed commit:** `975fb74`. The fixes below are uncommitted until Shang commits them.

## S1 — a failed image write can leave a partial file: **Accepted**

**Evaluation.** S1 is correct. `writeFile(path, buf, { flag: "wx" })` creates the file first and then writes into it. A failure partway through (for example `ENOSPC`) rejects with the partial file still on disk, and the route had no cleanup. My summary's claim that "any failure leaves nothing on disk" was too broad. It holds for every failure *before* the write (parse, type, AI, unreadable), but not for the write itself. Codex is also right that disk failures should stay a safe 500, not be reported as a client error.

**Fix** (`server/src/lib/upload.ts`; the route now calls it):
- **`writeNewFile(file, data)`:**
  1. Takes ownership with `open(file, "wx")`. If that fails, including `EEXIST` and `ENOENT`, it rethrows and **touches nothing**, because an existing file belongs to an earlier write.
  2. Writes everything, then closes the handle.
  3. If the write or the close fails, it closes the handle if still open (never leaking it), removes **its own** file with `rm(file, { force: true })`, and rethrows the **original** error.
  4. If the removal itself fails, it logs one fixed line (`Could not remove a partly written image: <filename>`), leaves the file in place, and still rethrows the original error.
- **`saveImage(uploadsDir, imageId, data)`:** the single write path. It goes through `imagePath` (refusing any ID that isn't generated), does `mkdir -p`, then calls `writeNewFile`.
- **`server/src/routes/scan.ts`:** replaces its inline `mkdir`/`writeFile` with `saveImage`. The doc comment now states the true guarantee: failures before the write never touch disk; a failed write removes its own file; and the route can still answer 500 with the fixed body.

**Regression tests** (`server/test/scan-write.test.ts`, new, 9 tests). Faults are injected by wrapping `node:fs/promises` with `vi.mock`; everything else uses the real filesystem in a temp directory.

| Case | Asserted |
|---|---|
| A write fails after 8 bytes have landed (`ENOSPC`) | rejects with `ENOSPC`, the directory is empty, the handle was closed exactly once |
| The close fails after a full write (`EIO`) | rejects with `EIO`, the file is removed |
| **Collision:** the file already exists | rejects with `EEXIST`, the existing file's contents are unchanged |
| The directory is missing | rejects with `ENOENT`, nothing created |
| The cleanup itself fails (`EPERM`) | rejects with the original `ENOSPC`, exactly one fixed log line, and the partial file stays (stated limitation) |
| **Route:** partial write | fixed `500 INTERNAL` body, no `ENOSPC`/`synthetic` text in the response, `uploads/` empty, handle closed |
| **Route:** the uploads path is a file, not a folder (`mkdir` fails) | fixed 500, nothing written, the existing file untouched |
| No fault, both direct and via the route | the image is written in full |

Before the fix, the module had no `writeNewFile` export, and **the route-level partial-write test failed against the committed route**, reproducing Codex's 8-byte orphan. Two cases passed straight away (a non-directory uploads path → 500, and the no-fault write), because those paths already behaved correctly.

## S2 — the global JSON parser runs before the scan limiters: **Accepted**

**Evaluation.** S2 is correct. `express.json` was mounted app-wide before the scan router. JSON sent to `/api/scan` was parsed, and malformed or oversized bodies rejected, before either limiter ran. So those requests used up no allowance, and an already-limited client could still make the server buffer up to 1 MB of JSON per request.

**Fix** (`server/src/app.ts`): the scan router is now mounted **before** `express.json`.
- `POST /api/scan` therefore runs both limiters before any body parsing, JSON or multipart. A non-multipart body is never read: multer skips it and the route answers `400 NO_FILE`.
- Every other request falls through to the JSON parser as before. The existing parser-error tests (`request-errors.test.ts`, which post to `/api/nope`) pass unchanged.

**Regression test** (`server/test/scan.test.ts`), with `perMinute: 2`:
1. Malformed JSON → `400 NO_FILE`, not parsed.
2. A 2 MB JSON body → counted. Its outcome is either `400 NO_FILE` or a client-side `ECONNRESET`/`EPIPE`; see the note below.
3. Malformed JSON → **`429 SCAN_LIMIT`**, and a valid PNG upload → 429. The scanner is never called.
4. Health → 200, and `POST /api/nope` with malformed JSON → still `400 BAD_JSON`.

This failed against the committed app, where the third request got 400 instead of 429.

**Note on the oversized case (behaviour change, not a regression).** Because the route no longer reads non-multipart bodies, the server answers a 2 MB JSON body before the client has finished sending it. Node then closes the connection, and the client may see a connection reset instead of the JSON 400. That's the point of S2: no buffering. Only a client sending the wrong kind of body to this route is affected. The real multipart path still drains the upload and answers 413 for over 10 MB (that test is unchanged and passes). I made the test accept either outcome and assert that the request was counted. It passed on 5 consecutive full-suite runs.

## Review focus answers: noted

- **Proxy trust (focus 3):** I agree that `trust proxy = 1` is only safe if all traffic goes through Render's proxy and that proxy appends or overwrites `X-Forwarded-For`. That's already carried to Task 10: verify Render's real header behaviour and how traffic reaches the app before relying on the per-IP limit.
- **The "no upload failure reaches a 500" claim (focus 2):** this was too broad, as Codex says. Disk failures legitimately return the fixed 500; S1 makes them clean up after themselves.
- **No new findings** on the image-ID contract, `findRepoRoot`, `ScanResult`, or the `ScanError` mappings.

## Decisions for Shang

None. Both fixes stay within the agreed design: no stack, data-model or milestone change. One behaviour change is worth knowing about: a large non-multipart body sent to `/api/scan` may get a connection reset instead of a 400 (see the S2 note). That only affects a client sending the wrong kind of body to the scan route.

## Verification (re-run after the fixes; offline only, no Gemini calls)

- `npm test` (root) → **`Test Files 10 passed (10)`, `Tests 239 passed (239)`**, up from 229: +9 in `scan-write.test.ts`, +1 in `scan.test.ts`.
- **Mutation checks.** Each mutation was applied, then the files were restored from backups and `cmp` confirmed it:

  | Mutation | Tests that fail |
  |---|---|
  | JSON parser mounted before the scan router again | 1 |
  | no `rm` cleanup | 4 |
  | cleanup also unlinks on `EEXIST` | 1 |
  | route bypasses `saveImage` (plain `writeFile`) | 1 |
  | don't close the handle before cleanup | **0 at first** |

  The surviving mutant taught me two things:
  1. On this Windows/Node setup, deleting a still-open file succeeds, so my code comment ("Windows can't delete an open file") was wrong. It now says "never leak the file handle".
  2. Nothing checked for the leak. The fault-injection handle now counts `close()` calls, and the partial-write tests assert exactly one. With that, the mutant fails 2 tests.
- `npm run build` → exit 0, with `smoke-dist: OK (… dist gemini, app, upload)`.
- `npm --prefix server run typecheck` → exit 0. `npm --prefix client run lint` → exit 0. All test files type-checked ad hoc (`npx tsc --ignoreConfig --noEmit --strict --noUncheckedIndexedAccess … test/*.ts`) → exit 0.
- **Runtime, compiled server** (`PORT=3097`, curl, malformed JSON only, which can't reach the scanner):
  - 8 × malformed JSON to `/api/scan` → `400` each;
  - the 9th → `429 SCAN_LIMIT`;
  - malformed JSON to `/api/nope` → `400 BAD_JSON`;
  - health → 200.

  `uploads/` doesn't exist afterwards. The server was then stopped.
- **Still unverified:** a real disk-full condition (only simulated), real client disconnects, Render's proxy behaviour (Task 10), and live Gemini (Task 5).

## Summary

- Changed:
  - `server/src/lib/upload.ts` (`writeNewFile`, `saveImage`);
  - `server/src/routes/scan.ts` (uses `saveImage`);
  - `server/src/app.ts` (scan router before `express.json`);
  - tests in `scan-write.test.ts` (new) and `scan.test.ts`.
- **S1:** a failed write removes its own partial file and never removes someone else's.
- **S2:** the scan limiters now run before any body parsing.
- The Task 04 verification was re-run and holds.
- Ready for Shang's commit and Codex round 2. Task 05 doesn't start until SHIP.
