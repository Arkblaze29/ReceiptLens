# Task 06 — Codex review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `599e39e640a6dca12abd205e3b0358b02e63abef` on `main`, compared with `01b17f2`. Working tree was clean at review start. Read the protocol, brief, earlier responses/carried decisions, Task 06 summary and listed files, and reviewed the committed increment. No Gemini calls were made.

## Ranked findings

**Blocker:** none.

### S1 — Should fix: image ownership and filesystem cleanup are outside the same serialized operation

**Location:** `server/src/routes/receipts.ts:38–45,67–82,87–95`, relative to `server/src/lib/store.ts:163–195`.

The store queue protects JSON writes and simultaneous ownership checks, but releases ownership before DELETE removes the image. A new save can pass the existence check and claim that image in between. The earlier DELETE then removes the new receipt's image. Independently reproduced with the real store and HTTP routes, pausing the delete continuation after `store.remove` completed: the new POST returned 201, DELETE returned 204, GET of the new receipt returned 200 with that image ID, and GET of its image returned 404. This is an allowed scheduling gap between existing awaits, not concurrent access to the private cache.

Reset has the analogous problem: it resets JSON, then independently enumerates/removes files while new saves may succeed. The summary acknowledges the reset/existence race, but the same issue also invalidates the new claim that one-image ownership makes deletion safe. A receipt saved successfully should not retain an image reference that an earlier overlapping operation subsequently deletes. This differs from the accepted orphan-image/shared-demo limitations.

**Concrete fix:** serialize the complete image-using save/update/delete/reset lifecycle, including image-existence validation, receipt mutation and related cleanup, at a shared application/service boundary (or an equivalent transaction API). A new owner must not be admitted while the previous owner's image deletion/reset cleanup is pending. Preserve the store's queue and 409 behavior; no database migration is needed. Ensure error paths wait for all started cleanup work to settle before releasing the lifecycle guard. Add deterministic route-level interleaving tests for DELETE versus reattachment and reset versus save; assert that surviving saved receipts reference existing images, or that the conflicting save is rejected/retried.

### S2 — Should fix: image-send races return a server error with an image content type

**Location:** `server/src/routes/receipts.ts:100–107`.

The initial `stat` does not guarantee the file remains available for `sendFile`'s own lookup/open. Concurrent deletion/reset can remove it between those steps. The resulting sendFile error reaches the generic handler, which turns a missing file into `500 INTERNAL`; because `res.type(...)` was already set, the JSON error retains the image content type. Independently removed the synthetic file after the route's successful stat and before sendFile: the response was status 500, `Content-Type: image/png; charset=utf-8`, and a body containing the fixed INTERNAL JSON. Clients expecting JSON errors may instead parse it as binary. The body did not leak the filesystem error, but the status/type contract is wrong.

**Concrete fix:** handle sendFile completion/errors explicitly. Map send-time `ENOENT`/missing-file errors to the standard image 404, and clear/reset image response headers before sending a JSON error when headers have not been sent. Delegate failures after headers/streaming have begun without trying to send another JSON response. Add a deterministic file-disappears-after-stat regression checking 404, JSON content type/body, no internal details, and normal image MIME/nosniff behavior on success. This remains relevant even after S1 because image reads can overlap a legitimate delete/reset.

**Nice to have:** none separately raised.

## Review focus answers

### 1. Store queue, persistence, recovery and copies

Within one `createStore` instance, all reads and mutations use the same promise tail. A failed operation rejects only its own result; the tail is recovered for later operations (`store.ts:104–109`). Persistence writes the fixed temp file, awaits rename, then changes the cache (`:111–115`). The committed 20-create, reset/create-order, failed-write and failed-rename tests pass. No JSON/cache divergence or unparsable file caused by those queued interleavings was found. S1 concerns image files outside this queue, not a failure of JSON serialization.

Missing storage is seeded; unparsable/schema-invalid stored content is reseeded with a fixed warning. Other read errors propagate instead of overwriting potentially inaccessible data. The documented corrupt-file replacement and single-instance/ephemeral storage choices remain accepted. A failed temp write/rename can leave the temp file, but does not publish its contents or update the cache; a later write overwrites it.

Returned list/get/create/update/remove/reset values are deep copies. The committed copy test and an independent nested-item mutation probe passed. Updates preserve generated identity/creation time; image uniqueness is checked within the same JSON queue. That uniqueness check is sound for simultaneous create/update claims, but cannot alone enforce the filesystem lifecycle invariant (S1).

### 2. Validation and future verify/stats interfaces

Required uppercase three-letter currency, category and per-row integer total enforce the carried rules. Null receipt total, subtotal, tax and unit price remain allowed; missing prices are not invented as zero. Currency missing/null/blank is rejected, never defaulted on save. Independent probes confirmed all four forms. Saved `Receipt.currency` is narrowed to string while scan `Extraction.currency` remains nullable.

All present money fields must be safe integers; positive finite quantities, real dates, bounded text/items, category membership and image-ID shape are checked. Unknown keys, including client IDs/timestamps, are dropped. The 200-row bound and text limits are reasonable for the planned form. No new rule was found that blocks the agreed blank-total/optional-field flow. Three-letter currency handling retains the already accepted code policy; this review does not request an ISO registry dependency.

The linear Unicode-aware sanitizer was moved unchanged into `payment.ts` and is used by both scans and saves. Existing Task 05 correctness/performance tests pass; an independent save-parser probe turned synthetic `VISA １２٣٤` into `VISA`. Privacy handling is not dependent on the client or the model. The future form still must require the user to pick an unclear scan currency and correct/delete unpriced rows before saving.

### 3. Image routes and one-image policy

The 409 rule is a reasonable scoped solution to simultaneous attachment sharing, and its queue-based check preserves self-updates. The required scan → save → image → delete integration test passes with a fake scanner. Path validation rejects traversal before filesystem access, production uploadsDir is absolute, and successful files have MIME selection and nosniff. The core path APIs are portable; this review ran on Windows, not Linux. S1/S2 are the remaining concurrency/error-handling problems. Client-controlled uploads cannot create filesystem symlinks through these routes; no new traversal defect was found.

Reset restricts deletion to names matching the established ID contract and preserves unrelated files. Open reset/delete access and cleanup of abandoned scans remain the accepted shared-demo design, not findings. The disclosed old-image orphan after PUT is unchanged by this review's recommendations.

### 4. Seed materialization and smoke check

The four seed receipts are explicitly fictional, contain no personal receipt/card data, use four categories and null image IDs, and validate through the same receipt input schema. Month-relative `{ monthsAgo, day }` is a reasonable improvement over fixed day offsets for guaranteeing this/last-month samples at seeding/reset. Dates clamp to month length and to today for the current month, including December/January rollover.

Besides the committed non-leap/year-boundary cases, independently checked the day-31 case for both this/last month on every day of leap year 2024. All 732 outputs were real dates, in the intended month and not after today. Existing stored dates are intentionally retained between resets rather than silently moving saved receipts.

The build smoke check imports compiled app/upload/store/validation code with stock Node, loads the actual fictional seed into a temporary store, and removes its temp directory in finally. It passed. Its deliberately incomplete invalid-body check mainly proves validator execution/import; the API tests provide the detailed validation evidence. It neither starts the real server nor calls Gemini.

## Second-opinion answers

**(a) Storage:** keep the agreed JSON demo store; fix cross-resource image lifecycle coordination without changing the storage stack.

**(b) Extraction:** keep Gemini and the injected scanner boundary; this task adds persistence, not new live model-accuracy or cost evidence.

**(c) Technical Execution risk:** successful saves losing their images and incorrectly typed image errors are the concrete risks (S1/S2). Existing queue/failure tests provide useful evidence for the JSON store itself.

**(d) MVP scope:** keep the agreed scope and correction UX priority; CSV remains optional after core verification, funded by trimming decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 13 files, 350 tests |
| `npm run build` | PASS: client/server build and compiled shared/Gemini/app/upload/store/validate smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module/HTTP probes | Reproduced S1/S2; passed required-currency rejection, Unicode payment cleanup, nested output-copy isolation and all-day leap-year seed boundaries |
| `git diff --check HEAD^ HEAD` | PASS |

Every independent HTTP request used an app with an explicitly injected scanner that throws if called. No real entry point was started, and no request could reach Gemini. No Gemini or external network calls, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Builds regenerated ignored artifacts. Synthetic data/image probes used temporary directories under `review/` and removed their files/directories. Only this report remains authored. Linux runtime, live deployment/proxy behavior and actual filesystem crash durability remain unverified.

**FIX FIRST — address S1 (serialize image ownership/cleanup with saves) and S2 (send-time image errors/status/content type), then commit fixes and response for re-review before Task 07.**
