# Task 01 — Codex review

**Date:** 2 Dec 2026. **Milestone:** M0 skeleton. **Base:** `bd1aa7d`; implementation is uncommitted.

Read the protocol, brief, both Task 00 responses, Task 1 of the plan, every file listed in the Task 01 summary, and supporting client configuration. Earlier accepted decisions are unchanged.

## Ranked findings

### Blocker

None.

### Should fix

**S1 — Expected JSON-parser rejections become server errors.** `server/src/app.ts:29–34`; coverage: `server/test/health.test.ts:5–20`.

The handler recognizes only `entity.parse.failed`; other body-parser failures fall through to `500 INTERNAL`. Reproduced against the compiled app using Supertest:

- `POST /api/nope`, JSON body containing a string of 1,048,576 characters: **500**, logged `request entity too large`.
- `POST /api/nope`, `Content-Type: application/json; charset=iso-8859-1`, body `{}`: **500**, logged `unsupported charset "ISO-8859-1"`.

These are request rejections, not unexpected server failures. The global parser runs before routing, so this also affects future JSON endpoints. **Concrete fix:** explicitly map recognized parser errors to safe JSON responses: `entity.too.large` → 413, unsupported charset/content encoding → 415, and relevant malformed-request errors → 400. Use fixed messages; do not expose arbitrary middleware error messages or blindly trust any thrown `status`. Keep unknown failures as generic 500s. Add regression assertions for status, error shape, content type, and absence of the synthetic request marker/stack. Preserve the existing sanitized `BAD_JSON` behavior.

### Nice to have

**N1 — Summary claims exact dependency pins that are not present.** `review/task-01-summary.md:11`, `:26`, `:51`; actual manifest: `server/package.json:17–31`.

Server dependency and devDependency versions use `^`, just as most client dependencies do. The lockfiles provide exact resolutions for `npm ci`; the manifests are not exact pins. **Concrete fix:** correct the summary to describe ranges plus lockfiles, and remove the claimed client/server pinning difference. No dependency change is requested.

## Review focus answers

### 1. Error handler safety and HTML paths

Health and unknown `/api` routes return JSON. A malformed JSON probe containing only a fictional marker returned **400 BAD_JSON** with a fixed message; neither the marker nor a stack was exposed. Oversize/charset probes also returned generic JSON without body/stack disclosure, but their statuses are wrong (S1).

`GET /nope` returns Express's HTML 404 because only `/api` has a fallback. This is outside the API namespace and production SPA serving belongs to Task 10, so it is not an M0 finding. No failing `/api/*` probe returned HTML. Future middleware must continue to send failures through the central handler before the SPA fallback.

The 500 response is sanitized. Logging `err.message` is not a general guarantee against sensitive logging once SDK errors exist: keep the planned safe AI error mapping when implementing Task 3. No current probe logged its request body.

### 2. Blocked esbuild/protobufjs scripts

Leaving them blocked is acceptable for the verified M0 paths: tests, client bundling, and server compilation all work in this installation. The installed `protobufjs` postinstall source only checks dependency version conventions and emits warnings; it does not generate runtime assets. No concrete M0 failure from blocking it was found. The AI transport and a fresh Linux install remain unverified. No scripts were approved or executed manually, and no packages were installed.

### 3. Shared code, output layout, and Render build

The current build passes, and `rootDir: ".."` with `outDir: "dist"` aligns with root `npm start` at `server/dist/server/src/index.js`. Root `install:all` uses each package's lockfile through `npm ci`, and the build runs the client before the server. Source and compiled environment-file paths resolve to `server/.env`; no real environment file was opened to test this.

The current shared import is **type-only**, so it proves TypeScript resolution, not runtime execution of shared money/totals modules through Vite. Verify that naturally in Task 2. A fresh Render/Linux install, dependency lifecycle behavior there, and production client serving have not been verified; Task 10 remains responsible for those. No structural reason to replace the agreed folder layout was found.

### 4. Exposure in files and configuration

The listed source/config files and `.env.example` contain no observed credentials or personal receipts; the example value is a placeholder. Both lockfiles parse as JSON and all resolved package URLs use `registry.npmjs.org`; no alternate resolved hosts or linked packages were found. This is a lockfile skim, not a vulnerability audit or a certification of transitive package contents.

Ignore checks confirm `server/.env`, build output, and dependency directories are ignored. `server/.env.example` matches the explicit exception and can be committed. No client code imports the Gemini SDK or reads a server credential. Task 01 files are candidates for commit, not already committed.

## Second-opinion answers

**(a) Storage:** Keep the agreed single-process JSON demo store; M0 introduces no reason to switch to SQLite.

**(b) Extraction:** Keep Gemini for the agreed structured-extraction workflow and build scope; actual accuracy, cost, quota, and account access remain unverified until the AI tasks.

**(c) Technical Execution:** No new architecture penalty is evident; correct request-error classification and later evidence for the complete scan-to-save flow matter more than expanding the skeleton.

**(d) MVP:** Keep the existing scope; CSV export remains the optional addition, paid for by trimming decorative polish after the core flow is verified.

## Verification

Environment: Node **v24.18.0**, npm **11.16.0**, Windows/PowerShell.

| Check | Observed result |
|---|---|
| `npm test` | PASS: 1 test file, 2 tests |
| `npm run build` | PASS: client TypeScript/Vite build and server compilation |
| `npm --prefix client run lint` | PASS, exit 0 |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| In-process Supertest probes of compiled app | Health 200 JSON; unknown API 404 JSON; malformed JSON 400 JSON; oversize and unsupported charset incorrectly 500 JSON; non-API 404 HTML |

The browser-to-Vite-proxy flow and production entrypoint startup reported by Claude were not independently rerun. No network AI calls, real environment-file reads, installations, dependency changes, staging, or commits were performed. The authorized build regenerated ignored artifacts; the only authored file is this review under `review/`.

**FIX FIRST — Correct S1's parser-error statuses and add regression coverage before accepting M0; N1 is a documentation-only correction.**
