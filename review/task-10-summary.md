# Task 10: Production serve and Render deploy (M2)

**Date:** 4 Dec 2026 · **Author:** Claude Code · **Plan:** lines 247–253 · **Builds on:** Task 09 (SHIP at `3e564d5`, closed `58fcfc3`)

**Status:** the local part and the live part are done (see "Live part: status"). The live service is `receiptlens-us` in Oregon. The "What was done" list below describes the first commit (Singapore, 1 hop); the later changes, to 3 hops and to Oregon, are in "Live results". Fixes from Codex round 1 are in `task-10-response.md`.

## What was done
- **`server/src/app.ts`:**
  - **Serving the built client (`clientDist`):**
    - `express.static` with `index: false`.
    - Files under `assets/` get `Cache-Control: public, max-age=31536000, immutable` (Vite hashes their names). Everything else, including the app page, gets `no-cache`, so a redeploy shows at once.
    - A refused path (a 4xx from serve-static, e.g. `..` or a malformed path) becomes a JSON 404, not a 500.
    - Dotfiles are ignored.
  - **Page fallback:** a GET or HEAD whose last path segment has no dot gets `index.html` (`no-cache`).
    - A missing file such as `/assets/gone.js` is never answered with the page served as JavaScript.
    - A dotfile path such as `/.env` never reaches the page either.
  - **JSON 404s:** after the `/api` handler, every other request, with or without a client, is a JSON 404 `NOT_FOUND`. Before this, a non-API 404 was Express's HTML page. So every error now has the `{ error: { code, message } }` shape.
  - **`/api/*` is unchanged:** it's matched before the client routes and still answers with its own JSON 404, case-insensitively (`/API/nope` too).
  - **Configurable client address:** `trust proxy` now comes from `trustProxyHops` (default 1, as before).
  - **`debugClientIp`:** turns on `GET /api/debug/client-ip`, which returns only the caller's own `{ ip, forwardedFor, trustProxyHops }` with `Cache-Control: no-store`. It's off by default and answers like any unknown API path.
- **`server/src/lib/config.ts`** (new):
  - `parseTrustProxyHops` accepts a blank value (meaning 1) or a whole number from 0 to 5. Anything else throws at start-up, including `true`, `1.5` and `0x1`. `true` in particular would trust the forgeable leftmost entry.
  - `parseDebugFlag` is on only for exactly `"1"`.
- **`server/src/index.ts`:**
  - Passes `client/dist` when `client/dist/index.html` exists; otherwise it warns "serving the API only".
  - Reads `TRUST_PROXY_HOPS` and `DEBUG_CLIENT_IP`, and warns while debug is on.
  - The start-up line now says whether it's serving the app and API, and the trust proxy setting.
  - The photo clean-up still starts here with the shared image lock (unchanged; carried from Task 08).
- **`render.yaml`** (new): a Blueprint for one free web service, first in Singapore (now Oregon, `receiptlens-us`, see "Live results").
  - Build `npm run install:all && npm run build`, start `npm start`, health check `/api/health`, `autoDeployTrigger: commit`.
  - `GEMINI_API_KEY` uses `sync: false`, so Render prompts for it in the dashboard and it's never committed. `TRUST_PROXY_HOPS` was `"1"` (now `"3"`, measured).
  - The field names were checked against Render's blueprint docs on 4 Dec.
- **`package.json`, `server/package.json`, `server/package-lock.json`:** `engines.node` changed from `>=24` to `>=24 <25`.
  - Render uses `engines` as its fallback Node selector, and its docs warn that an unbounded range resolves to the latest release.
  - The lockfile line is that package's own `engines` copy. It was edited by hand to match; no npm command was run.
- **`server/.env.example`:** documents `TRUST_PROXY_HOPS` and `DEBUG_CLIENT_IP`.
- **`server/scripts/smoke-dist.mjs`:** stock Node now also:
  - imports the compiled `config`;
  - starts the compiled app with a temp client folder on a random local port;
  - checks that `/dashboard` returns the page and `/api/nope` returns a JSON `NOT_FOUND` over a real socket.
- **`NOTES.md`:**
  - three Task 10 decisions;
  - a "Deploying on Render" section with the settings;
  - the five-step client-address check.
- **Tests:**
  - `server/test/static.test.ts` (11): page and asset serving with cache headers, HEAD, the fallback, missing assets, `/api` JSON 404s (including `/api`, `/api/`, `/API/nope`), `/apiary` as a page, non-GET JSON 404s, dotfile and traversal paths as JSON 404s, and no-client mode.
  - `server/test/proxy.test.ts` (11): the parsers, the debug endpoint at 0, 1 and 2 hops, and the scan limit not being reset by changing a forged leftmost entry while separate real clients keep separate limits. The scan-limit tests use empty POSTs, which are counted before parsing, so there's no scan and no Gemini call.

## Why: decisions and deviations
- **The proxy hop count is measured, not assumed.**
  - Render's docs don't state it.
  - The two Render community threads on it couldn't be read (their forum host fails DNS).
  - A community report found by search says Render *appends* to a client-sent `X-Forwarded-For`.
  - With 1 trusted hop, Express reads the entry the proxy added (the rightmost), which a client can't forge. If Render has more hops, that entry would be a shared proxy address, and every user would share one scan limit. That fails safe (no bypass) but is too strict.
  - The opt-in endpoint and NOTES' five steps settle it on the live service. The hop count is an environment value, so fixing it needs no code change.
- **The debug endpoint, not logs.** Logging client addresses would keep personal data in Render's logs. The endpoint shows callers only their own address, only while it's on.
- **All non-API 404s are JSON now.** This follows the global constraint that every error has the one shape. Nothing in the client depends on Express's HTML 404.
- **The page fallback is "no dot in the last segment", not "accept: text/html".** It's simpler, it doesn't depend on headers, and the app has no dotted page paths.
- **`render.yaml` and the dashboard settings in NOTES:** the plan allowed either. A Blueprint makes the settings reviewable, and Shang can still create the service by hand from NOTES.
- **Not done:** security headers such as a CSP, and compression. Neither is in the plan; they're candidates for Task 11 if time allows.

## Verification (local, 4 Dec)
- **`npm test`:** server 22 files, 504 tests (482 + 22 new); client 3 files, 30 tests. All pass.
- **`npm run build`:** client `tsc -b` + Vite; server tsc + `smoke-dist: OK (… config, and served a client page over a socket)`.
- **`npm --prefix server run typecheck`:** clean. **`oxlint` (client):** exit 0. **`git diff --check`:** clean.
- **The new tests were written first and failed on the old code:**
  - the config module was missing;
  - the page and asset requests got 404s;
  - non-API 404s were HTML.
  - Tightening the traversal test then found `/.secret` served the app page, because `extname` doesn't count a dotfile as an extension. It was fixed with the last-segment rule, and the test now requires a JSON 404 for all 6 paths.
- **Local production run** (`npm start`, compiled, one port, real `client/dist`), from the page:
  - `/`: 200 HTML, `no-cache`.
  - The hashed JS asset: 200, one-year `immutable`.
  - `/receipts/some/page`: the app page.
  - `/api/nope` and `/api/debug/client-ip`: JSON 404s.
  - `/.env`, `/assets/gone.js` and `POST /`: JSON 404s.
  - `/favicon.svg`: 200 `image/svg+xml`.
  - `/api/health` and `/api/stats?range=all`: 200.
  - The start-up log: `ReceiptLens listening on http://localhost:3001 (app and API, trust proxy 1)`.
- **At 375 px on the production build:** a manual fictional receipt for $7.00 took this month from $31.00 to $38.00, 3 receipts. The page loaded only its JS, its CSS and its API calls (one stats request, so no StrictMode duplicate). No errors on that page load; the only console 404s were the 5 deliberate probes above. Then a reset brought back the 4 seed receipts. `uploads/` is empty.
- **Compiled start-up checks:**
  - `TRUST_PROXY_HOPS=true` stops with "TRUST_PROXY_HOPS must be a whole number from 0 to 5" (exit 1).
  - `DEBUG_CLIENT_IP=1 TRUST_PROXY_HOPS=2` prints the debug warning and "trust proxy 2".
- **Not verified:**
  - anything on Render;
  - whether Render's build installs devDependencies (its docs say `NODE_ENV=production` is set at runtime only); to be read in the first build log;
  - which Node 24.x Render picks;
  - a fresh-clone `npm run install:all` (it would install packages, which needs Shang's OK; Render's build does exactly this).

## Live results (4 Dec)
- **Deployed from the Blueprint** at https://receiptlens-ps12.onrender.com (Singapore, since replaced by Oregon; see below).
  - The runtime log shows `listening on http://localhost:10000 (app and API, trust proxy 1)`, so Render's `PORT` was used and the built client was found.
  - There's no "GEMINI_API_KEY is not set" warning, so the key was picked up.
  - The build log wasn't captured, because Shang couldn't find it. So which Node 24.x Render picked, and how devDependencies were installed, are not recorded; the build itself succeeded, since TypeScript and Vite output is being served.
- **Live route checks** (from the browser pane, same as the local run):
  - `/` and `/dashboard` return the page (`no-cache`).
  - The hashed JS returns with a one-year `immutable` cache, and its file name is identical to the local build's.
  - `/api/health` is OK (`gemini-3.5-flash-lite`).
  - `/api/nope`, `/.env`, `/assets/gone.js` and `POST /` are JSON 404s.
  - `/api/stats` without a range is 400; `range=all` shows the 4 seed receipts.
  - With debug off, `/api/debug/client-ip` is a JSON 404.
- **Shang opened the site on a phone over mobile data:** it loaded and worked.
- **Client-address check with `DEBUG_CLIENT_IP=1`:** 18 requests from the laptop, 15 of them with a forged header.
  - Every `X-Forwarded-For` was `[forged…], client, Cloudflare, Render internal 10.x`, and the forged entries were always leftmost.
  - **With 1 hop, `req.ip` was Render's internal address,** and it varied between requests. So the scan limit was shared at random across users.
  - **Fixed:** `TRUST_PROXY_HOPS` is now `"3"` in `render.yaml`. A regression in `server/test/proxy.test.ts` replays the measured chain, with documentation addresses: 3 hops gives the client, 1 gives Render's proxy, 4 gives the forged entry.
  - No real addresses are recorded.

- **After the fix (`9aefb6b` deployed; the log shows `trust proxy 3`):**
  - 12 laptop requests: 1 plain, 10 with a forged entry, and 1 with three forged entries. Every `req.ip` was the same real client address: never a forged entry, never Render's `10.x`, and always the entry just before Cloudflare's.
  - Shang's phone on mobile data: `ip` is a different public address (not `10.x`, not the laptop's), so each device has its own scan limit.
  - The dashboard-only `DEBUG_CLIENT_IP` survived the Blueprint sync on push.

- **Live scan fails with 503 AI_UNAVAILABLE (open):**
  - The Render log shows `Gemini call to gemini-3.5-flash-lite failed (status 400)`. Google rejected the request; it isn't a 429 or a missing key, and the reply comes back in under 0.5 s.
  - The same build with the local key scanned `docs/eval/adversarial-receipt.png` correctly (200, 8.7 s, total 2180), so the request itself is fine.
  - Shang re-entered `GEMINI_API_KEY` in Render; the deploy was live, and a scan still got a 400.
  - **Diagnostic change:** the failure log now adds Google's machine-readable codes, e.g. `(status 400, INVALID_ARGUMENT/API_KEY_INVALID)`. Only `error.status` and the ErrorInfo `reason` are read from the SDK's JSON error, and only if each matches `^[A-Z][A-Z0-9_]{0,63}$`. Google's free-text message and metadata are never logged, which keeps the Task 1/3 rule. There are 2 new tests in `server/test/gemini.test.ts`: the exact log line, and refusal of free text, lower case, over-long codes, non-JSON and non-errors.
  - **Result:** the live log read `(status 400, FAILED_PRECONDITION)`, with no ErrorInfo reason. Per Google forum reports, this is most likely the location check on the caller's IP. Render Singapore's outbound ranges (74.220.52.0/24, 74.220.60.0/24) geolocate to SG and US on ipinfo, which doesn't confirm it.
  - **Shang's decision:** move to Oregon as a new service, `receiptlens-us`. Render can't change a region, and a Blueprint sync never deletes a service, so the Singapore one is deleted by hand. The hop count must be re-measured there, and the URL above will change.
  - **Oregon result:** https://receiptlens-us.onrender.com is live. `/api/health` is OK, and a scan of `docs/eval/adversarial-receipt.png` returned 200 in 8.2 s, with the same extraction as the local run (total 2180). The same key and build fail from Singapore and work from Oregon, which strongly supports the location cause; Google's own message wasn't seen.
  - **Hop re-check on Oregon (`DEBUG_CLIENT_IP=1`):** 5 laptop requests, 1 plain and 4 with forged entries (one with three). Every `X-Forwarded-For` was `[forged…], client, Cloudflare, Render internal 10.x`, the same shape as Singapore. Every `ip` was the real client address, never forged and never `10.x`, so `TRUST_PROXY_HOPS=3` holds. No real addresses are recorded.

## Live part: status
1. **Service created from the Blueprint (done).** The first was in Singapore, then replaced by `receiptlens-us` in Oregon (above). The build log wasn't captured, so the Node 24.x version Render picked isn't recorded.
2. **`/api/health` on `onrender.com` (done).** Both services answered OK. Singapore's URL now answers 404, since Shang deleted that service.
3. **Client-address check (done twice).** It gave 3 hops on Singapore, and the same chain on Oregon. `DEBUG_CLIENT_IP` was removed afterwards, and `/api/debug/client-ip` on Oregon is a JSON 404.
4. **Phone run on Oregon (done, by Shang).**
   - Uploaded `docs/eval/adversarial-receipt.png` and scanned it; the total read $21.80.
   - Corrected one field and saved; the dashboard went up by the receipt.
   - Reset the demo.
   - Shang reports that everything went well. This is his report: I didn't see the phone screen.

## Known gaps / risks
1. **The hop count depends on Render's proxy chain.** It was measured on both regions on 4 Dec. If Render adds or removes a proxy, the scan limit could become shared (too few hops) or forgeable (too many). NOTES has the five-step re-check.
2. **Free-plan waking takes about a minute.** The first request after 15 idle minutes is slow; the demo video should allow for it.
3. **Each push to `main` redeploys and resets the demo data** (`autoDeployTrigger: commit`). This is acceptable for a demo; it can be `off` if Shang prefers.
4. **Errors from static files** use the generic "Nothing here" message, and a page path that ends in a dot-name such as `/v1.2` gets a JSON 404 instead of the app. The app has no such paths.
5. **Gemini refuses Render Singapore with `FAILED_PRECONDITION`.** Most likely Google's location check; it's inferred, because Google's message text is never logged. Oregon works today, but the same kind of refusal could appear for a US address later. The log line would show it.

## Shang's decisions (4 Dec)
- **`GET /api/debug/client-ip` stays,** opt-in and off by default. It's used once for the hop check, then switched off.
- **`autoDeployTrigger: commit` stays,** so the live site always matches `main`. Avoid pushing while recording the demo or during judging.
- **The service is created from the Blueprint (`render.yaml`) first.** If Render blocks it on the free workspace, create it by hand from NOTES.md and delete `render.yaml`, so there's one source of truth.
- **Pushing to GitHub, creating the Render service and setting `GEMINI_API_KEY` are Shang's actions.**

## Review focus (for Codex)
1. Can any request outside `/api` return something other than the page, a real file from `client/dist`, or a JSON error? Think of traversal, encoded paths, dotfiles, HEAD and non-GET methods.
2. Is the `/api` JSON contract intact for every path and method, including case variants and paths that only look like `/api`?
3. Is the trust-proxy design right given that Render appends to `X-Forwarded-For`? Is the debug endpoint safe while on, and inert while off?
4. Does `render.yaml` match Render's current spec? Is the bounded `engines` range right?
5. Does the live evidence above cover the plan's "done when"?
6. Can `googleReason` ever let free text, a key or receipt content into the log? Does it keep the Task 1/3 rule that SDK error messages are never logged?
7. Is the region change in `render.yaml` (new name `receiptlens-us`, `region: oregon`) right? Is the reasoning recorded honestly, with the inference marked as such?

## Files to review
- `server/src/app.ts`, `server/src/index.ts`, `server/src/lib/config.ts`, `server/src/lib/gemini.ts` (`googleReason`, `logFailure` only)
- `server/test/gemini.test.ts` (the two reason-logging tests)
- `server/test/static.test.ts`, `server/test/proxy.test.ts`
- `server/scripts/smoke-dist.mjs`
- `render.yaml`, `package.json`, `server/package.json`, `server/package-lock.json` (the `engines` line), `server/.env.example`
- `NOTES.md` (Task 10 decisions and "Deploying on Render")
