# Task 04: `POST /api/scan` (M1)

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Milestone:** M1 · **Base commit:** `06b1382` (Task 03 at SHIP), plus the uncommitted Task 03 closing review files. Nothing from this task is committed yet.

## What was done

| File | Purpose |
|---|---|
| `server/src/lib/upload.ts` (new) | Upload handling and the image-ID rules: `sniffImageType` (magic bytes for JPG/PNG/WebP), `IMAGE_ID_RE`, `newImageId`, `imagePath`, `MAX_UPLOAD_BYTES`, and `uploadImage`, a multer memory-storage wrapper that maps every parse failure to a fixed 413/400 |
| `server/src/routes/scan.ts` (new) | `scanRouter`: per-IP rate limits → parse → sniff → scanner → `normaliseExtraction` → write the image → `ScanResult`. Also holds `ScanError` → HTTP status, and `DEFAULT_SCAN_LIMITS` (8 per minute, 60 per day) |
| `server/src/lib/time.ts` (new) | `singaporeToday()`, the YYYY-MM-DD date in Asia/Singapore. Task 03 required the route to pass Singapore's date |
| `server/src/app.ts` | `AppDeps` gains `scanReceipt`, `uploadsDir` and an optional `scanLimits`; `trust proxy` is set to 1; the scan router is mounted |
| `server/src/index.ts` | Wires the real scanner from `GEMINI_API_KEY`. A missing key logs one warning, and scans then answer 503 `AI_UNAVAILABLE`. `uploadsDir` is `<repo root>/uploads` |
| `shared/types.ts` | Adds `ScanResult`; `Category` is now imported as a type and re-exported |
| `server/scripts/smoke-dist.mjs` | Also builds the compiled app and runs `sniffImageType` under stock Node (express, multer and express-rate-limit as ESM) |
| `server/test/scan.test.ts` (new) | 48 tests |
| `server/test/helpers.ts` (new) | `baseDeps()` and `tempDir()`. The default scanner throws, so a test that shouldn't scan can't do so by accident |
| `server/test/health.test.ts`, `request-errors.test.ts` | Use `baseDeps()` for the new required deps; the assertions are unchanged |

## Why: rulings and deviations from the plan

1. **The image is written only after a successful scan,** not as soon as the sniff passes. The plan says "saved only after sniff passes" and also "unreadable → no image kept". Writing last meets both, with no cleanup path, so a 4xx/5xx never leaves a file behind. A mutation that writes before the scan fails 8 tests.
2. **The rate limiters run before multer,** so oversized, malformed and wrong-type uploads count towards the limit too. Otherwise a client could spam 10 MB bodies without ever being limited. The test uses rejections from multer itself, so it fails if the order is swapped (see Verification).
3. **Two separate limiters,** one per minute and one per day, each answering `429 SCAN_LIMIT` with its own message ("Wait a minute…" / "…try again tomorrow"). They send standard `RateLimit` headers (draft-8) and no legacy `X-RateLimit-*`. `AppDeps.scanLimits` is optional and exists so tests can exercise the daily limit.
4. **Extra 400 `BAD_UPLOAD` errors.** The plan doesn't specify these: two files, a file in a field other than `image`, or a malformed multipart body. Without them, they'd become a 500 or `NO_FILE`. The message is fixed and never includes multer or busboy text. A non-multipart body (such as JSON) gets 400 `NO_FILE`.
5. **The 415 message** says: "Only JPG, PNG or WebP photos are supported. iPhone HEIC photos: set the camera to Most Compatible (Settings → Camera → Formats) or upload a screenshot." An empty file also gets 415, because it has no magic bytes.
6. **The scanner gets the sniffed MIME type,** never the client's. The file extension also comes from the sniff (tested: JPEG bytes uploaded as `photo.png` with `image/png` become `.jpg`).
7. **`ScanError` → HTTP** follows the plan: 429 / 503 / 504 / 502. The body uses the `ScanError`'s fixed message. `AI_BAD_OUTPUT` from `normaliseExtraction` (a wrong shape) also returns 502. Any other error is rethrown to the existing handler: a fixed 500 `INTERNAL`.
8. **Missing `GEMINI_API_KEY`:** the server still starts, so health and the coming receipts and stats routes work, and scans return 503 `AI_UNAVAILABLE`. That beats crashing at boot on a demo host.
9. **`uploadsDir`** is the nearest ancestor holding `client/` and `shared/package.json`, plus `/uploads`. That's the same folder whether the server runs from `server/src` (tsx) or `server/dist/server/src` (built), and whatever the working directory is. `uploads/` is gitignored.
10. **`writeFile(..., { flag: "wx" })`:** a UUID collision would fail rather than overwrite.
11. **Upload limits:** `files: 1`, `fields: 10`, `parts: 11` and `fileSize: 10 MB` (busboy's default field size cap of 1 MB still applies). A file of exactly 10 MB is accepted (tested).

## Verification (run in this session; actual output)

- **TDD:** the tests were written first. The first run failed with `Cannot find module '../src/lib/upload.js'`, while the existing 181 tests passed with the new deps shape.
  - *Caveat:* as in Task 03, it failed at module level, so the assertions were never individually seen failing. All 48 then passed on the first implementation run, which is why I ran the mutation checks below.
- **Mutation checks.** Each mutation was applied, then the three source files were restored from backups and `cmp` confirmed it:

  | Mutation | Tests that fail |
  |---|---|
  | trust the client's MIME type | 6 |
  | `AI_TIMEOUT` mapped to 503 | 1 |
  | UTC date instead of Singapore's | 1 |
  | write the image before the scan | 8 |
  | no `trust proxy` | 1 |
  | `imagePath` without the ID check | 9 |
  | 413 mapped to `BAD_UPLOAD` | 1 |
  | no `fileSize` limit | 1 |
  | **limiters after multer** | **0 at first** |

  - **The surviving mutant was a weak test:** the "rejected uploads count" test used GIFs, which pass multer and are rejected in the handler, after the limiters, so they counted in either order.
  - I strengthened the test to use 4 wrong-field posts, which multer rejects, plus 4 GIFs. The mutant now fails it.
- `npm test` (root) → **`Test Files 9 passed (9)`, `Tests 229 passed (229)`**: scan 48, gemini 70, gemini-transport 5, money 52, totals 26, categories 14, error-handler 8, request-errors 4, health 2 (per-file counts from the vitest JSON reporter).
- `npm run build` → exit 0, with `smoke-dist: OK (… dist gemini, app, upload)`.
- `npm --prefix server run typecheck` → exit 0. `npm --prefix client run lint` → exit 0. All test files type-checked ad hoc (`npx tsc --ignoreConfig --noEmit --strict --noUncheckedIndexedAccess … test/*.ts`) → exit 0.
- **Runtime, compiled server** (`PORT=3098 node server/dist/server/src/index.js`, curl). Only requests that are rejected **before** the scanner were sent, so Gemini couldn't be called:
  - no file → `400 NO_FILE`;
  - HEIC bytes as `image/jpeg` → `415 UNSUPPORTED_TYPE` with the HEIC message;
  - an 11 MB PNG → `413 FILE_TOO_LARGE`;
  - a file in the wrong field → `400 BAD_UPLOAD`;
  - requests 5–8 → 400;
  - **request 9 → `429 SCAN_LIMIT`**, with `RateLimit: "8-in-1min"; r=0; t=60` and `RateLimit-Policy` headers;
  - health still returns 200.

  `uploads/` didn't exist before or after the run, so nothing was written. The server was then stopped.
- **Not verified:**
  - A successful scan through the real server: the real Gemini call, the image landing in `<repo>/uploads`, and `ScanResult` from real output. That's Task 5.
  - Rate limiting behind Render's actual proxy, which is Task 10. Locally, `X-Forwarded-For` with `trust proxy = 1` is tested.

## Known gaps / risks

- **The rate limit uses an in-memory store:** it resets on restart and isn't shared across instances. That's fine for one Render instance; a sleeping service resets the counts.
- **The `trust proxy = 1` assumption:** if Render adds more than one proxy hop, `req.ip` would be a proxy's address and all users would share one limit. To check in Task 10.
- **`issue` text in the 422 message comes from Gemini** (capped at 200 characters). The client must render it as text.
- **Images are kept after a successful scan even if the user never saves the receipt.** Orphan cleanup isn't in the plan. The demo reset in Task 6 clears `uploads/`, and Render's disk is ephemeral anyway.
- **The per-day limiter** is a fixed 24 h window from the first request, as express-rate-limit's memory store does it, not "until midnight". The message says "try again tomorrow", which is approximately right.

## Review focus (questions for Codex)

1. Is ordering the limiter before parsing right, and is counting failed or rejected requests acceptable?
2. Is any upload failure still able to reach a 500, or leave a file on disk? Think of client aborts mid-upload, busboy errors and `writeFile` failures.
3. Is `trust proxy = 1` with the default key generator (which includes express-rate-limit's IPv6 subnet handling) safe against `X-Forwarded-For` spoofing for a single-proxy deploy?
4. Is the `findRepoRoot` approach for `uploadsDir` robust enough, compared with an explicit `UPLOADS_DIR` setting?
5. Is anything in the `ScanResult` contract missing for Task 8's verify form? Note the nullable `extraction.currency` carried from Task 03.

## Files to review

- `server/src/lib/upload.ts`, `server/src/routes/scan.ts`, `server/src/lib/time.ts`
- `server/src/app.ts`, `server/src/index.ts`, `shared/types.ts`
- `server/test/scan.test.ts`, `server/test/helpers.ts`, plus the deps-only changes in `server/test/health.test.ts` and `request-errors.test.ts`
- `server/scripts/smoke-dist.mjs`
