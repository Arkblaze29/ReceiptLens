# Task 10 — Codex review

**Date:** 4 Dec 2026 (Asia/Singapore). **Committed state:** `39c0bc1` on `main`. Reviewed all five commits in `58fcfc3..HEAD`: `3df5d70` (production serving), `9aefb6b` (three proxy hops), `45b045d` (Google diagnostics), `8a14672` (Oregon), and `39c0bc1` (closing evidence). Read the protocol, Codex brief, earlier Task 01–09 responses/carried decisions, Task 10 summary and its listed files. Working tree was clean at review start; offline execution therefore exercised committed source. No Gemini or live-site calls were made.

## Ranked findings

**Blocker:** none.

### S1 — Should fix: static directories return Express's HTML redirect page

**File:** `server/src/app.ts:43–49`. **Category:** correctness / response contract.

`express.static` retains its default `redirect: true`. The real build contains `assets/`, so `GET /assets` returns **301**, `Location: /assets/`, and a generated HTML **Redirecting** document. `HEAD /assets` also returns 301; a query string or encoded directory name does not prevent it. This is neither the app page, a real dist file, nor a JSON error, contrary to the requested production contract. The redirect is generated inside serve-static, so the subsequent fallback/error handlers cannot normalize it.

**Independent reproduction:** synthetic dist with `assets/app.js`; `/assets`, `/assets?x=1` and `/%61ssets` all returned HTML 301s. `/assets/` itself returned the app page.

**Fix:** disable static directory redirects and let directory requests follow the chosen page/JSON policy. Add GET and HEAD regressions for a real dist directory, including its encoded spelling and query string, asserting there is no generated redirect document.

### S2 — Should fix: static/fallback failures retain file headers and misclassify client preconditions as 500

**File:** `server/src/app.ts:52–65`. **Category:** correctness / error handling.

File sending can stage headers before failing. Neither callback clears them. With `Range: bytes=999999-` on an existing JS file, the result is a **404 JSON-shaped body labelled `text/javascript`**, retaining `Content-Range`, `Accept-Ranges` and **one-year immutable caching**. A failing `If-Match` produces the same mislabeled, immutable 404. On the SPA fallback `/`, both conditions instead produce **500**, with a JSON-shaped body labelled `text/html`; the Range response also retains `Content-Range`.

These were independently reproduced against a temp dist. A valid short Range returned a normal 206 control response. The issue is in the new static-serving paths; it does not reopen the previously fixed image endpoint.

**Fix:** normalize errors before headers are sent in both paths: clear staged representation/range/cache headers before emitting JSON, and deliberately map expected client precondition/range failures rather than treating them as INTERNAL. After headers are sent, preserve the existing close/forward behavior rather than attempting a second response. Test status, JSON content type/body, range headers and cache policy for both static files and fallback pages, retaining successful GET/HEAD/206 behavior.

### S3 — Should fix: diagnostic decoding can replace the original SDK error and accepts arbitrary code-shaped strings

**File:** `server/src/lib/gemini.ts:167–181`. **Category:** correctness / diagnostic boundary.

The `ErrorInfo` predicate calls `String(d['@type'])` on parsed JSON. A JSON object such as `{"toString":null}` throws **TypeError: Cannot convert object to primitive value**. Only `JSON.parse` is caught. Thus `logFailure` throws before `call` rethrows the SDK error, losing its status. Independently injected failures showed:

- original **429** → `AI_UNAVAILABLE`, rather than `RATE_LIMITED`;
- original **503**, with a successful fallback available → `AI_UNAVAILABLE` after **one** call, so fallback never runs.

The same decoder's lexical check is not a fixed-code allowlist: a synthetic JSON error with status `FICTIONAL_RECEIPT_CONTENT` and reason `FICTIONAL_SECRET_TOKEN`, under `@type: "not-google.ErrorInfo"`, returns both strings. Raw `error.message` and metadata are not copied, and **no real key/content leak was observed**; nevertheless the claim that nothing sensitive can ever pass is stronger than this validation establishes. The suffix test does not establish a genuine Google ErrorInfo type either.

**Fix:** make diagnostic decoding non-throwing and fail closed: require a string with the exact expected ErrorInfo type, validate fields without coercion, and never let diagnostics replace the original transport exception. For the absolute no-arbitrary-text logging guarantee, emit only recognized fixed status/reason tokens and omit unknown tokens. Add malformed-`@type` tests through the scanner proving 429 mapping and 503 fallback survive, plus negative tests for unrelated type names and unknown uppercase payloads. Retain the useful known-code diagnostics without logging the SDK message or metadata.

### S4 — Should fix: active deployment instructions recreate the superseded region and proxy setting

**File:** `NOTES.md:39–41`; related stale current-status text in `review/task-10-summary.md:5,33–35`.

The current **Deploying on Render** instructions still say **Singapore** and **`TRUST_PROXY_HOPS=1`**, claiming to match the Blueprint. The committed Blueprint actually specifies Oregon and 3. Following these instructions for the explicitly allowed manual deployment would recreate the region where scanning was reported to fail and the proxy setting already measured to give rotating/shared limiter keys. Later historical results contradict the recipe but do not make it safe to follow.

**Fix:** update the active recipe to `receiptlens-us` / Oregon / 3 and retain the re-measurement procedure. Reconcile the summary's top-level pending status and original settings with the completed live evidence, either updating them or clearly labelling them historical. Preserve the chronology and mark the location explanation as inferred. No redeployment or new live scan is required merely to fix these instructions.

**Nice to have:** no additional finding.

## Review focus answers

1. **Non-API response surface:** **not yet restricted to the promised three outcomes**: S1 gives generated redirect HTML, and S2 gives errors mislabeled as JS/HTML. The tested traversal paths do not disclose files outside dist. However, the fallback checks raw `req.path` and only the last segment: `/%2eenv`, `/.secret/route` and malformed `/%E0%A4%A` returned the app page in independent probes. That does not leak a dotfile, but the documentation should not imply every encoded/dot-segment/malformed path is a JSON refusal unless that policy is explicitly enforced. HEAD correctly suppresses the body, including on errors; the status/headers still need the fixes above.

2. **API contract:** mounting the API and its JSON catch-all before static serving preserves ordinary API success/error routing and unknown-path errors, including `/api`, `/api/`, `/API/nope`, and non-GET requests. `/apiary` is correctly outside that mount. A literal encoded slash such as `/api%2fnope` does not match Express's `/api` mount and currently gets the app page; it does not reach or bypass an API operation. Successful automatic `OPTIONS /api/receipts` returns 200 `text/plain` (`GET, HEAD, POST`), so “every API method returns JSON” would be too broad; the carried requirement is the **error** envelope, not replacing successful HTTP protocol responses. No new API-handler regression found.

3. **Proxy design/debug endpoint:** **3 is justified for the recorded ingress**, rather than by a generic assumption about Render. The recorded Oregon requests retain the real client immediately before Cloudflare/internal entries despite one or several forged leftmost entries. The replay test establishes 3 → client, 1 → internal proxy, 4 → forged entry. An independent offline rate-limit probe at **3** returned **400, 400, 429** for one client with changing forged entries, then **400** for a second client. The phone/laptop distinction is recorded for Singapore; Oregon's recheck is laptop-based. These observations support the chosen setting, not a universal guarantee against future routing changes or a shorter alternate ingress. Numeric trust must match the actual path, as the [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies/) explains. The debug endpoint is opt-in, no-store and reports the current request; while enabled it also exposes that request's proxy-chain addresses, not strictly only the public client IP. It stores no addresses itself. Default-off JSON 404 is tested; its live removal is attributed to the summary.

4. **Blueprint/Node:** the committed web/node/free service, `region: oregon`, build/start/health fields, `autoDeployTrigger: commit` and secret `sync: false` match the [current Blueprint reference](https://render.com/docs/blueprint-spec). Root/server/lockfile Node bounds agree at `>=24 <25`, consistent with Render's [upper-bound recommendation and version-selection precedence](https://render.com/docs/node-version). Higher-priority environment/version-file settings can override engines; the actual deployed minor version was not captured. Render currently documents `NODE_ENV=production` as [runtime only](https://render.com/docs/environment-variables), consistent with the build approach. Successful deployment supports that a usable bundle was built; absent the build log, it does not independently prove the exact Node version or install sequence. No install was performed in this review.

5. **Plan “done when”:** **covered by the recorded owner report**, specifically the Oregon phone upload → scan ($21.80) → correction → save → dashboard increase, followed by reset. This is Shang's observation as relayed in the summary, not a phone session observed or repeated by Codex. Local compiled serving is independently covered by the passing socket smoke; the summary additionally records the real production build run. The missing Render build log leaves version/install details unverified but does not itself negate the phone acceptance evidence. The stale top-level “pending” statement needs S4's reconciliation; the four findings still prevent SHIP.

6. **Google diagnostics/privacy:** the code parses the SDK message as a JSON container but does not intentionally print its free-text message field, metadata, image or model output. Expected status/reason tokens are useful; Google's [error-design contract](https://google.aip.dev/193) separates stable machine reasons from request-specific metadata. **It is not an unconditional content guarantee for arbitrary SDK error shapes:** S3 demonstrates both an escaping TypeError and acceptance of unrelated uppercase payloads. Exact type checks, fixed-token output and a non-throwing decoder address this without reverting to raw message logging. Tests using one invalid mixed-case key-like string do not prove all sensitive strings are excluded.

7. **Region change/inference:** `receiptlens-us` with `region: oregon` correctly models a new service; Render [does not support changing an existing service's region](https://render.com/docs/regions). Preserve Shang's decision and the recorded manual deletion of Singapore. Same key/build working locally and in Oregon while Singapore returned FAILED_PRECONDITION **supports** a location-dependent explanation; it does not prove Google's precise refusal cause. The summary/Blueprint already mark that explanation as inferred. The US success is evidence for that one recorded scan, not a promise that all future outbound addresses will be accepted. S4 corrects the contradictory active recipe, not the decision to move.

## Second opinions

**(a) Storage:** keep the accepted single-instance JSON demo store; static serving and diagnostics do not justify SQLite or authentication changes.

**(b) Extraction:** keep Gemini and the correction flow; the recorded Oregon scan establishes one deployment success, not general accuracy/cost superiority over Tesseract.

**(c) Technical Execution risk:** error handling and reliable production behavior matter here: fix S1–S3 and align the deployment recipe. No numerical judging-score prediction is made.

**(d) MVP scope:** retain the agreed scope; optional CSV remains the best small stretch after core verification, paid for with decorative polish rather than checks/submission evidence.

## Verification and limits

| Check | Independently observed result |
|---|---|
| `npm test` | PASS: server **22 files / 507 tests**, client **3 files / 30 tests** |
| `npm run build` | PASS: client type-check/Vite; server compilation and stock-Node smoke, including local socket page/API checks |
| `npm --prefix server run typecheck` | PASS |
| `npm --prefix client run lint` | PASS |
| `git diff --check 58fcfc3..HEAD` | PASS |
| Independent directory GET/HEAD/encoded/query probes | REPRODUCED S1 |
| Independent invalid Range / If-Match on real temp files and fallback page, with valid 206 control | REPRODUCED S2, including immutable error caching on assets |
| Injected malformed Google ErrorInfo with 429/503 | REPRODUCED S3: TypeError loses transport status/fallback |
| Synthetic unknown uppercase diagnostic fields | REPRODUCED S3's output-boundary limitation; no real secret used |
| Three-hop spoofed-header rate-limit probe | PASS: 400, 400, 429 for one client, then 400 for another |

The green existing suites do not cover the counterexamples above. Probes ran from stdin against installed Node/tsx/Supertest dependencies with synthetic data and temp dist/store folders. Only local test sockets were used. Client/shared code, save validation/payment sanitization and sweep implementation have no changes in this range; tests pass and `index.ts` still starts sweeping with the same lock passed to receipt mutations. Earlier money, currency, null-total, photo recovery, late-result, shared-demo and ephemeral-storage decisions remain intact.

Only this report was authored. Builds regenerated ignored artifacts. No application/test edits, dependencies installed, credentials/environment files read, real-server entry point started, live-site/Gemini calls, live receipt/reset operations, staging, commits, pushes or deployment. Public documentation was consulted only for the configuration/protocol questions above. Live results remain attributed recorded evidence, with the limits stated explicitly.

**FIX FIRST — fix S1 (directory redirects), S2 (static/fallback error headers and status), S3 (safe diagnostic decoding), and S4 (current deployment instructions), then re-review.**
