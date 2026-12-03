# Task 06: Store, seed, receipts CRUD, images, reset (M2)

## What was done
- **`shared/types.ts`:** `Receipt` (an Extraction with a required `currency`, plus `id`, `createdAt`, `category`, `imageId` and `note`) and `ReceiptInput` (a Receipt minus `id` and `createdAt`).
- **`server/src/lib/validate.ts`:** `receiptInputSchema` (zod) applies the plan's "Field rules":
  - item `totalCents` is required; receipt `totalCents`, `subtotalCents`, `taxCents` and `unitPriceCents` are whole cents or `null`;
  - money must be a safe integer;
  - `currency` is required (`^[A-Z]{3}$`);
  - `category` must be one of the 7;
  - `date` must be a real `YYYY-MM-DD` or `null`;
  - `imageId` must match `IMAGE_ID_RE` or be `null`;
  - text is trimmed, with blank turning into `null`; merchant, name and payment method are capped at 200 characters, the note at 1000;
  - at most 200 items, each with a quantity above 0 or `null`;
  - unknown keys are dropped.

  `parseReceiptInput` returns the first issue as `"<path>: <message>"`. `receiptSchema` is the stored form.
- **`server/src/lib/store.ts`:** `createStore(dataDir, seedPath, { today?, now?, fs? })`, with `list`, `get`, `create`, `update`, `remove` and `reset`.
  - One promise queue covers every operation, reads included.
  - Each write goes to `receipts.json.tmp` and is renamed over `receipts.json`. The in-memory copy changes only after the rename succeeds.
  - A missing file is seeded. An unparsable or schema-invalid file is seeded with one `console.warn` line.
  - The store returns copies, never its own objects.
  - `ImageInUseError` stops two receipts sharing one image.
  - `materialiseSeedDate` turns the seed's `{ monthsAgo: 0|1, day }` into a Singapore date. It's clamped to the month's length and, for this month, to today.
- **`data/seed.json`:** 4 fictional SGD receipts, marked "(Demo)": Groceries, Dining, Transport and Health. Two are dated this month and two last month.
- **`server/src/lib/payment.ts`:** `stripCardDigits`, moved unchanged out of `gemini.ts` so both scans and saves use it.
- **`server/src/routes/receipts.ts`:** mounted after `express.json`.

  | Route | Answers | Details |
  |---|---|---|
  | `GET /api/receipts` | 200 | |
  | `GET /api/receipts/:id` | 200 or 404 | |
  | `POST /api/receipts` | 201 | 400 `VALIDATION_ERROR`; 409 `IMAGE_IN_USE` |
  | `PUT /api/receipts/:id` | 200 | 400, 404 or 409 |
  | `DELETE /api/receipts/:id` | 204 | Deletes the receipt's image file |
  | `POST /api/demo/reset` | 200 | Returns the reseeded list; deletes only uploaded files named like an image id |
  | `GET /api/images/:id` | 200 or 404 | Ids are checked against `IMAGE_ID_RE` before any filesystem access; a valid id with no file is 404; served with its MIME type and `X-Content-Type-Options: nosniff` |

  A save with an `imageId` whose file doesn't exist answers 400.
- **`app.ts` and `index.ts`:** `AppDeps.store` is required. `index.ts` uses `<repo>/data/receipts.json` and `<repo>/data/seed.json`.
- **`scripts/smoke-dist.mjs`:** also runs the compiled store against the real seed in a temp folder, plus compiled validation.
- **Tests:** `server/test/store.test.ts` (20) and `server/test/receipts.test.ts` (36). `helpers.ts` gains `SEED_PATH`, an `input()` fixture and a temp store in `baseDeps`.

## Why: decisions and deviations
- **The currency is required on save.** This is the requirement carried from task-03 and Shang's decision of 3 Dec. `Receipt.currency` is `string`, not `string | null`, so a scan with a null currency can't be saved until the user picks one (the picker comes in Task 8).
- **One image, one receipt (`409 IMAGE_IN_USE`).** This isn't in the plan, which says DELETE removes the image file. Without the rule, a scan saved twice would give two receipts sharing a file, and deleting one would break the other's image. The check runs inside the store queue, so it can't race.
- **Card digits are also stripped on save.** Shang said not to save personal details, and the edit form lets users type freely.
- **Reads go through the queue too.** Every response then reflects all earlier writes, and the in-memory copy can't run ahead of the file.
- **Reset returns the reseeded list (200), not 204.** The plan doesn't specify; the client can show it straight away.
- **Reset deletes only files whose names match `IMAGE_ID_RE`,** so a stray or foreign file in `uploads/` is never touched.
- **Seed dates use `{ monthsAgo, day }`, not day offsets,** because offsets can't guarantee "this month and last month". For example, 35 days before 1 March is in January. The plan's intent (dates relative to load time, so the dashboard is never empty) is kept.

## Verification (run in this session; actual output)
- **Test-first:** the new test files failed before the implementation (6 files failed to import the missing modules).
- **Suite:** `npm test` → `Test Files 13 passed (13)`, `Tests 350 passed (350)`.
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → `smoke-dist: OK (... dist gemini, app, upload, store, validate)`.
- **Lint:** `npm --prefix client run lint` → exit 0.
- **Whitespace:** `git diff --check` → clean.
- **Mutation checks:** 21 of 21 killed; the files were restored byte for byte afterwards. The mutants:
  - the cache changes before the rename;
  - no queue;
  - a failed write poisons the queue;
  - writing in place with no rename;
  - no schema check when loading;
  - the image check is off;
  - update doesn't exclude the receipt itself;
  - no today clamp on seed dates;
  - no defensive copies;
  - update loses `createdAt`;
  - the currency is optional;
  - cents accept any number;
  - no payment strip;
  - unbounded items;
  - a lenient date;
  - delete keeps the image;
  - reset deletes every file;
  - no image-existence check on save;
  - no file check on `GET /images`;
  - no `nosniff`;
  - 409 is mapped to 500.
- **Dev server:** checked live against the running server (tsx watch, port 3001).
  - `GET /api/receipts` → the 4 seed receipts, newest first (2026-12-02, 12-01, 11-25, 11-18).
  - `GET /api/images/..%2F..%2Fpackage.json` → 404.
  - `POST {"totalCents":12.5}` → 400 `VALIDATION_ERROR`.
  - `data/receipts.json` was created and is gitignored.
- No Gemini calls.

## Known gaps / risks
- **A crash between writing the temp file and renaming it** leaves `receipts.json.tmp` behind. It's overwritten by the next write, and the previous `receipts.json` is still whole. A real crash wasn't tested; failures were simulated by injection only.
- **Replaced images aren't deleted.** When a PUT changes `imageId`, the old image file stays until the demo reset. The client never changes the image in the MVP.
- **Unsaved scans stay on disk:** scanned images that are never saved remain in `uploads/` until reset (accepted in Task 4).
- **The image check and the save aren't atomic:** a reset can run between the existence check and the save. The receipt is then saved pointing to a deleted image, and `GET /images` answers 404.
- **Reset and delete are open to anyone.** This is the accepted shared-demo trade-off: there are no accounts.
- **A corrupt `receipts.json` is replaced by the seed,** losing whatever was in it. This is the plan's behaviour for the demo.

## Review focus (questions for Codex)
1. Can any interleaving of `create`, `update`, `remove` and `reset` leave the file and the in-memory copy out of step, or the file unparsable?
2. Is anything in `receiptInputSchema` too strict for the verify flow (Task 8), or too lenient for the stats (Task 7)?
3. Is the 409 `IMAGE_IN_USE` rule sound? Is the stat-then-`sendFile` image route safe on Windows and Linux?
4. Does `materialiseSeedDate` keep "this month and last month" correct on every day of the year, including 1 January and the 29th to 31st?

## Files to review
- `shared/types.ts`
- `server/src/lib/validate.ts`, `server/src/lib/store.ts`, `server/src/lib/payment.ts`, `server/src/lib/gemini.ts` (import only)
- `server/src/routes/receipts.ts`, `server/src/app.ts`, `server/src/index.ts`
- `data/seed.json`
- `server/scripts/smoke-dist.mjs`
- `server/test/store.test.ts`, `server/test/receipts.test.ts`, `server/test/helpers.ts`
- `NOTES.md` (Decisions, 3 Dec, Task 6)
