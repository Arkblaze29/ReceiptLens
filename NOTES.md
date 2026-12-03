# ReceiptLens — build notes

Decisions made and bugs fixed, for the README and Devpost write-up. Newest at the bottom of each section.

## Decisions
- **2 Dec — Storage:** JSON file store kept. Render free has an ephemeral disk, so data resets when the service sleeps; the server re-seeds. Documented as a limitation.
- **2 Dec — Deployment:** one Render web service (Express serves the built React app), not two. No CORS needed.
- **2 Dec — Shared demo:** visible notice not to upload personal receipts; `/api/scan` rate-limited per IP to protect the Gemini quota.
- **2 Dec — Money:** integer cents everywhere; Gemini returns amounts as printed strings and the server converts them without floats.
- **2 Dec — Blank total allowed:** saved, excluded from spending totals, counted as "no total".
- **2 Dec — Codex review after every task** (see `review/`).
- **2 Dec — No dotenv:** Node 24's built-in `process.loadEnvFile` reads `server/.env`.
- **2 Dec — Toolchain (Task 1):** Node 24.18, Express 5.3, TypeScript 7.0, Vite 8.4, React 19.3, vitest 5.1. Linter: oxlint (from the official Vite template).

- **2 Dec — Money parsing (Task 2):** `toCents` rejects anything it can't read exactly — `"12,30"` (European decimal) → null, not 1230; more than 2 decimals → null, never rounded; float artefacts like `0.1+0.2` → null. Accepts `S$`/`SGD`/`RM` prefixes, thousands commas, and trailing-minus discounts (`"2.00-"`).
- **2 Dec — Category suggestion (Task 2):** whole-word keyword matching, merchant first then items. Substring matching wrongly turned "Community Centre" into Health ("unity").
- **2 Dec — Totals check (Task 2):** service charge, discounts and rounding are signed line items; GST-inclusive and GST-exclusive receipts both reconcile; no tolerance — off by 1 cent is a mismatch.
- **3 Dec — Gemini extraction (Task 3):** structured output via `responseJsonSchema`; amounts come back as printed strings and are converted to cents on the server. Fallback to `gemini-3.1-flash-lite` only on 404/503, never on 429; one 30 s deadline covers the whole scan, including the fallback. The SDK is wrapped behind a single `GenerateFn`, so every failure path is tested offline, and the real SDK is tested with an injected `fetch` (no sampling params sent, request ends on a user turn, no silent SDK retries).
- **3 Dec — Untrusted model output (Task 3):** zod drops unknown keys, so text printed on a receipt can't add fields. Card numbers are masked to the last 4 digits, text is capped at 200 characters, and unreadable values become `null` with a warning, never 0. Logs record only the model name and HTTP status.
- **3 Dec — Currency in totals notes (task-02 N1):** a MYR receipt's check reads "MYR 12.00", not "$12.00"; amounts are never converted.
- **3 Dec — Scan endpoint (Task 4):** the photo's type is decided by its magic bytes, never its filename or MIME type, so a HEIC renamed `.jpg` or a PDF is refused with a hint (set the iPhone camera to Most Compatible). The image is saved under a server-generated UUID only after the scan succeeds, so failed scans leave nothing on disk. Scans are limited per IP (8 a minute, 60 a day), counted before the upload is even parsed, to protect the shared demo's Gemini quota. The "is this date in the future?" check uses Singapore's date, not the server's UTC date.

## Bugs fixed
- **2 Dec — Built shared code couldn't run in Node (found by Codex, task-02 B1):** `shared/` compiled as CommonJS but ran under the server's ESM package scope (`exports is not defined`). Tests and Vite didn't catch it because they run TypeScript source. Fixed with `shared/package.json` (`"type": "module"`); every server build now runs a plain-Node smoke check of `dist/`.
- **2 Dec — Letters silently stripped from amounts (task-02 S1):** `toCents("abc12.30")` returned 1230. Now only `SGD`/`MYR`/`RM` and `S$`/`$` are recognised.
- **2 Dec — Totals could falsely match on huge amounts (task-02 S2):** large lines that cancel out overflowed float precision mid-sum. `checkTotals` now sums exactly with BigInt and returns "unknown" for anything outside the safe range.
- **2 Dec — Parser rejections returned 500 (found by Codex, task-01 S1):** an oversize JSON body or an unsupported charset/encoding fell through to `500 INTERNAL`. Now they map to 413/415/400 via a fixed table of body-parser error types, with fixed messages; regression tests in `server/test/request-errors.test.ts`.
- **2 Dec — Error lookup matched inherited keys (found by Codex, task-01 round 2 S2):** the parser-error table was a plain object, so an error with `type: "constructor"` matched `Object.prototype` and crashed the error handler. Now a `Map`; 8 fallback regressions in `server/test/error-handler.test.ts`.
- **2 Dec — 404 message showed `/nope` instead of `/api/nope`:** Express strips the mount path from `req.path`; fixed with `req.baseUrl + req.path`.
- **3 Dec — Foreign currency relabelled as SGD (found by Codex, task-03 S1):** a receipt where Gemini returned `RM` was turned into SGD, losing the non-SGD flag, so it would have counted as SGD spending. Now `RM` → MYR and `S$` → SGD. Anything unclear (`$`, `US$`, `Ringgit`…) is left blank for the user to pick on the verify form — Shang's call, so a good scan isn't thrown away and SGD is never guessed. Only a missing currency defaults to SGD.
- **3 Dec — Partly written images left on disk (found by Codex, task-04 S1):** if saving an image failed halfway (e.g. disk full), a broken partial file stayed in `uploads/`. Image writes now open the file exclusively and remove their own partial file on any write or close failure, without ever deleting an existing file. Tested by injecting filesystem faults.
- **3 Dec — JSON parsing ran before the scan limit (found by Codex, task-04 S2):** malformed or oversized JSON sent to the scan endpoint was rejected by the JSON parser before the rate limiter saw it, so it never counted. The scan route now runs before any body parser.
