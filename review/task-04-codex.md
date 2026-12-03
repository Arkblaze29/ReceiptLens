# Task 04 — Codex review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `975fb74f91f4282903988cabacec9f6e4a070c44` on `main`, compared with `8a44f9c`. Working tree was clean at review start. Read the protocol, brief, Task 00–03 responses and accepted decisions, Task 04 summary, listed files, and committed increment. The summary's pre-commit wording is historical.

## Ranked findings

**Blocker:** none.

### S1 — Should fix: a failed image write can leave a partial file

**Location:** `server/src/routes/scan.ts:77–79`.

Writing after normalization protects against parse, type, AI and unreadable failures, but `writeFile(..., { flag: "wx" })` is not transactional. It can create the file, write some bytes, then reject (for example, disk exhaustion). There is no cleanup path. Independently injected an OS-style failure after writing the first 8 bytes to the generated filename: the route returned the fixed `500 INTERNAL`, but the uploads directory retained one 8-byte `.png`. This contradicts the route/summary's guarantee that any failure leaves nothing on disk and can accumulate corrupt orphan images. The existing tests only cover failures before persistence.

**Concrete fix:** make ownership of the exclusively created file explicit, close its handle on every path, and remove that request's file when writing/closing fails. For example, acquire with `open(path, "wx")`, then write/close inside guarded cleanup. Do not blindly unlink on `EEXIST`: that file belongs to an earlier successful write. Keep filesystem failures as safe server errors rather than misclassifying disk exhaustion as a bad client upload. Add fault-injection regressions for partial-write failure, directory/open failure, and an existing-file collision; assert the partial file is removed and the existing file is preserved. State cleanup limitations honestly if the filesystem also refuses removal.

### S2 — Should fix: the global JSON parser runs before the scan limiters

**Location:** `server/src/app.ts:23,29` (ordering relative to `server/src/routes/scan.ts:51–53`).

The limiters precede multer, but not all parsing: `express.json` runs first. Malformed/oversized JSON and unsupported JSON encodings fail there and never reach either scan limiter. Even already-limited clients can make the server buffer/parse JSON at `/api/scan`. With `perMinute: 1`, independently sent three malformed JSON requests from the same address: all returned `400 BAD_JSON`; the following no-file scan request still returned `400 NO_FILE`, proving the earlier failures consumed no scan allowance. This falls short of the stated before-parsing/count-rejected-requests behavior.

**Concrete fix:** put the scan router and its limiters before the global JSON parser, or otherwise arrange for both scan limiters to run exactly once before any scan-body parser. This multipart-only route need not JSON-parse rejected non-multipart bodies. Preserve JSON parsing/error behavior for other API routes. Add tests showing repeated malformed and oversized JSON requests to `/api/scan` consume its allowance and that a later request receives `429 SCAN_LIMIT` before body parsing, while health remains unaffected.

**Nice to have:** none separately raised.

## Review focus answers

### 1. Limiter ordering and counting rejected requests

Counting rejected attempts is appropriate for this shared demo and prevents bypassing the upload-processing limit with repeated invalid multipart bodies. Both minute/day limiters precede multer and sniffing, and the committed wrong-field test pins that order. S2 covers the remaining global-parser gap. The accepted in-memory, single-instance limitation is unchanged; rejected requests at the minute limiter need not also reach the daily limiter to remain blocked.

### 2. Upload failures, 500s and disk cleanup

Expected multipart parse failures are mapped to fixed `400 BAD_UPLOAD`, except size overflow → `413 FILE_TOO_LARGE`. Multer uses memory storage, so those paths do not create images. Inspected installed multer's request-error/abort and busboy error handling. A direct parser probe with a failing, incomplete multipart request stream completed with fixed `400 BAD_UPLOAD`, with the synthetic internal error detail absent. A disconnected client cannot necessarily receive a JSON response, but this does not require writing an image.

The committed tests pass for wrong field, extra files, malformed multipart, empty/unsupported content, oversize input and the exact 10 MB boundary. Type/scan/normalization/unreadable failures precede persistence. Disk setup/write failures can legitimately return 500; their HTTP response remains the fixed `INTERNAL` body. S1 is the missing cleanup when a write has already created a file. The claim that no upload failure can ever return 500 is therefore too broad. Successfully scanned images abandoned before saving remain the already disclosed orphan/reset limitation, not a new finding.

### 3. Image IDs, traversal and proxy trust

**Image-ID contract:** `IMAGE_ID_RE` enforces lower-case UUID v4 with an allowed variant and `.jpg|.png|.webp` extension (`upload.ts:32`). `newImageId` uses `randomUUID` and an extension selected from the sniffed MIME type (`:35–36`). `imagePath` rejects invalid IDs before joining (`:40–41`); neither the client filename nor a client-provided ID reaches the write. Independent compiled-module probes confirmed generated-ID containment and rejection of traversal, absolute paths and encoded traversal; the committed tests also cover wrong version, uppercase, unsupported extension, suffix traversal and trailing newline. No path-traversal defect found in this increment. Signature sniffing is a format gate, not proof that the entire image decodes; any later model failure is handled by the scanner contract.

**Proxy trust:** `trust proxy = 1` uses the rightmost forwarded address after trusting the immediate peer. It is safe for this purpose only when every public path goes through the intended proxy and that proxy overwrites the header or appends the actual client address. Forged entries farther left then do not control the selected IP. Independent fake-scanner requests with two different left entries and the same rightmost address shared one limit; changing the rightmost address received a separate allowance. Thus direct access to this Express listener, or a proxy that passes client-controlled headers unchanged, permits spoofing. IPv6 subnet grouping in the default key generator does not authenticate forwarding headers. This matches [Express's proxy guidance](https://expressjs.com/en/guide/behind-proxies/), which warns about shorter request paths with numeric hop counts. Keep the agreed setting provisionally; Task 10 must verify actual Render header behavior and ingress topology before relying on it for quota protection. No claim that Render is currently deployed or verified is made.

### 4. Upload-directory discovery

`findRepoRoot` walks from the module directory, not the working directory, and selects the nearest ancestor with `client/` and `shared/package.json` (`index.ts:17–21`). That fits both the source and current compiled layout. An explicit `UPLOADS_DIR` setting is unnecessary for the agreed repository-based, ephemeral demo deployment. A future packaging change that omits those directories would need a corresponding configuration change. This was checked by source/layout inspection; the real entry point was not started, avoiding environment-file loading and real scanner wiring.

### 5. ScanResult and error contracts

`ScanResult` contains extraction, totals check, warnings, suggested category and stored image ID. That supplies Task 8's verification form. Nullable `extraction.currency` is preserved; Task 6 must reject missing/null currency on save, and Task 8 must require the user to choose it without substituting SGD. Shang's decision remains accepted. Image fetching and save integration remain Task 6 work.

All four `ScanError` mappings are correct and tested: `RATE_LIMITED` → 429, `AI_UNAVAILABLE` → 503, `AI_TIMEOUT` → 504, `AI_BAD_OUTPUT` → 502. Normalization errors also take the 502 path. Parser/rate-limit errors use fixed messages; unknown failures use the fixed 500 response. The 422 message deliberately includes the capped model-provided unreadability issue, as planned, so the future client must render it as text. No SDK exception detail, image bytes or parser error text was found leaking in these HTTP responses. Scanner logging protections from Task 03 are unchanged.

## Second-opinion answers

**(a) Storage:** keep the agreed JSON demo store; fix image-write cleanup without changing the accepted ephemeral/shared-demo design.

**(b) Extraction:** keep Gemini and the injected scanner boundary; live accuracy, schema acceptance, account access, cost and quota still need Task 5 evidence.

**(c) Technical Execution risk:** S1/S2 weaken failure handling and upload protection; fix them, then verify real proxy behavior at Task 10 and receipt/failure behavior at Task 5. No stack change is justified.

**(d) MVP scope:** keep the agreed scope; CSV remains optional after core verification and should displace decorative polish rather than validation or evidence.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 9 files, 229 tests |
| `npm run build` | PASS: client/server build and stock-Node shared/Gemini/app/upload smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent Node stdin probes against compiled modules | Reproduced S1/S2; passed generated-ID containment/traversal rejection, parser-side incomplete-request stream failure mapping, and rightmost-forwarded-address limiter behavior |
| `git diff --check HEAD^ HEAD` | PASS |

Every request in the independent probes used an explicitly injected scanner; no real server entry point was started and no request could reach Gemini. No Gemini calls, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Consulted only the linked Express documentation externally. Builds regenerated ignored artifacts. Synthetic partial-file probes used a temporary directory under `review/` and removed their files/directory; only this report remains authored. Live Gemini, deployment, and real-client network disconnect behavior remain unverified.

**FIX FIRST — address S1 (partial-write cleanup) and S2 (scan limits before all body parsing), then commit the fixes/response for re-review before Task 05.**
