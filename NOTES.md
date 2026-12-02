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

## Bugs fixed
- **2 Dec — Built shared code couldn't run in Node (found by Codex, task-02 B1):** `shared/` compiled as CommonJS but ran under the server's ESM package scope (`exports is not defined`). Tests and Vite didn't catch it because they run TypeScript source. Fixed with `shared/package.json` (`"type": "module"`); every server build now runs a plain-Node smoke check of `dist/`.
- **2 Dec — Letters silently stripped from amounts (task-02 S1):** `toCents("abc12.30")` returned 1230. Now only `SGD`/`MYR`/`RM` and `S$`/`$` are recognised.
- **2 Dec — Totals could falsely match on huge amounts (task-02 S2):** large lines that cancel out overflowed float precision mid-sum. `checkTotals` now sums exactly with BigInt and returns "unknown" for anything outside the safe range.
- **2 Dec — Parser rejections returned 500 (found by Codex, task-01 S1):** an oversize JSON body or an unsupported charset/encoding fell through to `500 INTERNAL`. Now they map to 413/415/400 via a fixed table of body-parser error types, with fixed messages; regression tests in `server/test/request-errors.test.ts`.
- **2 Dec — Error lookup matched inherited keys (found by Codex, task-01 round 2 S2):** the parser-error table was a plain object, so an error with `type: "constructor"` matched `Object.prototype` and crashed the error handler. Now a `Map`; 8 fallback regressions in `server/test/error-handler.test.ts`.
- **2 Dec — 404 message showed `/nope` instead of `/api/nope`:** Express strips the mount path from `req.path`; fixed with `req.baseUrl + req.path`.
