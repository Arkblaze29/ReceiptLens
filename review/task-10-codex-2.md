# Task 10 — Codex second-round review

**Date:** 4 Dec 2026 (Asia/Singapore). **Committed state:** `35da7fbef43f3c80b9afef9d6f08e103c89ae8c8` on `main`. Reviewed `git show HEAD` and `git diff 39c0bc1..HEAD`, including implementation, regressions and documentation. Read `review/README.md`, the Codex brief, Task 10 summary, first-round review and response, preserving earlier carried decisions. The working tree was clean at review start; local checks exercised committed source. No Gemini or live-site requests.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Per-ID resolution

### S1 — RESOLVED: static directories no longer redirect

**Source:** `server/src/app.ts:66–80`.

`redirect: false` prevents serve-static's generated directory redirect. Independent GET/HEAD checks for `/assets`, `/assets?x=1`, `/%61ssets`, `/%61ssets?x=1` and `/assets/` returned the app page with no Location header. The committed regression covers plain/query/encoded variants. No redirect regression found.

### S2 — RESOLVED: file failures return clean JSON with the intended status

**Source:** `server/src/app.ts:35–52,76–88`.

`fallthrough: false` delivers file errors to the wrapper instead of silently discarding their status. The shared `fileFailure` helper removes staged file headers before forwarding fixed 412/416 errors. Both the static and SPA-fallback paths use it.

Independent GET/HEAD checks on an asset, `/`, `/dashboard` and `/index.html` verified:

- unsatisfiable Range → **416 JSON**;
- failing If-Match → **412 JSON**;
- no stale Content-Range, Accept-Ranges, Last-Modified, Location, immutable/one-year cache policy or file ETag;
- the ETag Express generates for the JSON representation is distinct from the file ETags, as the response explicitly documents.

The important `fallthrough: false` integration details also hold: the wrapper calls ordinary `next()` for other static 4xx, so a missing page or malformed escape still reaches the established page rule. Missing dotted assets, dotfiles and the checked traversal paths remain JSON 404s. Non-GET/HEAD methods skip serve-static, avoiding its bare 405; POST/PUT/PATCH/DELETE/OPTIONS probes outside `/api` returned JSON 404s. A valid asset Range still returned **206** with the expected bytes.

**Mid-stream behavior was independently fault-injected over local sockets.** For both an asset and `/dashboard`, the file stream emitted eight synthetic bytes and then failed. Each response remained the already-started 200, was cut off, and contained only those eight bytes: no appended JSON and no attempted header mutation after headers were sent. The early `res.headersSent` branch therefore preserves the established no-second-response behavior.

### S3 — RESOLVED: diagnostic decoding fails closed without replacing SDK errors

**Source:** `server/src/lib/gemini.ts:144–195`.

The entire decoder is guarded. It reads own properties without coercion, requires exactly `type.googleapis.com/google.rpc.ErrorInfo`, and emits only fixed set members. Compared the sets with Google's primary definitions: all **17 statuses** match [google.rpc.Code](https://raw.githubusercontent.com/googleapis/googleapis/master/google/rpc/code.proto), and all **43 selected reasons** match [google.api.ErrorReason](https://raw.githubusercontent.com/googleapis/googleapis/master/google/api/error_reason.proto); `ERROR_REASON_UNSPECIFIED` is deliberately omitted. Unknown reasons are omitted from diagnostics rather than changing scan behavior.

Independent probes verified that object/number/null/array type values, suffix lookalikes and unknown uppercase payloads cannot introduce arbitrary diagnostic text. Even an Error with a throwing message getter and a revoked Proxy returned undefined rather than escaping the decoder. Fourteen injected scanner cases spanning primitive/malformed/hostile JSON bodies preserved **429 → RATE_LIMITED**, or invoked the **503 fallback** exactly once and used its successful result. Synthetic private markers in message/metadata/unknown-code fields did not appear in captured logs. The committed exact known-code log test remains green.

This resolves the first-round malformed-body failure and arbitrary-token acceptance without printing Google's free-text message or metadata. No claim about handling arbitrary hostile status getters elsewhere in the SDK boundary is needed for this JSON-body fix.

### S4 — RESOLVED: current deployment guidance matches Oregon / three hops

**Sources:** `NOTES.md` “Deploying on Render” and region results; `review/task-10-summary.md:5,29–32`; `render.yaml`; `server/.env.example`.

The active recipe names `receiptlens-us`, Oregon and `TRUST_PROXY_HOPS=3`, matching the Blueprint. The environment example deliberately retains the local default of 1 and now explicitly distinguishes Render's measured value of 3. That is an explained environment difference, not contradictory deployment guidance.

The summary's current status is complete; the initial Singapore/one-hop setup is labelled historical. NOTES now separates the Singapore phone/laptop address comparison from Oregon's laptop-only proxy check. The recorded phone acceptance flow on Oregon remains attributed to Shang. The location-policy explanation remains an inference from FAILED_PRECONDITION and the differing regional results, not a newly established Google diagnosis. No live observation was repeated in this round.

## Review focus and carried requirements

1. **Non-API surface:** the independently checked responses now stay within the app page, a real dist file/partial file, or a clean JSON error, subject to normal HEAD semantics and deliberately truncated mid-stream failures. Encoded/dot-segment paths retain the documented page-versus-404 rule; no hidden file was disclosed.
2. **API contract:** API routing precedes static serving and is unchanged by this fix. The existing API, parser and image error tests pass. Successful automatic OPTIONS behavior remains as assessed in round 1; it is not a JSON error-contract violation.
3. **Proxy/debug design:** unchanged; retain the recorded evidence for three hops, default-off diagnostics and the recheck procedure. It supports the measured ingress rather than every hypothetical/future proxy chain.
4. **Blueprint/Node:** service settings and bounded engines are unchanged; the round-1 configuration assessment stands. This round compares the corrected documentation to committed configuration, not to a newly inspected Render dashboard.
5. **Live acceptance:** the recorded Oregon phone upload → scan → correct → save → dashboard update covers the plan's “done when” as owner-reported evidence. No new phone/live-site check or deployed-version assertion is made. The missing build log still leaves the exact deployed Node minor/install details unverified.
6. **Diagnostics:** S3 now restricts output to the fixed names and makes decoding non-throwing; known diagnostics remain useful without arbitrary SDK text logging.
7. **Oregon decision:** preserved. The new-service approach and recorded outcome are not reopened, and the location explanation remains marked as inferred.

Client/shared code, saved-receipt validation/payment sanitization, stats and image-sweep wiring are unchanged in `39c0bc1..HEAD`. Integer cents, explicit stats range, missingTotal/excludedNonSgd notes, ReceiptForm correction/recovery behavior and late-result guards therefore retain their previous review assessment, with their suites passing now. The entry-point shared-lock cleanup requirement and accepted shared-demo/ephemeral-storage decisions remain intact.

## Second opinions

**(a) Storage:** keep the accepted single-instance JSON demo store; no new reason for SQLite or an authentication redesign.

**(b) Extraction:** retain Gemini with user correction; offline error tests add no live accuracy/cost comparison with Tesseract.

**(c) Technical Execution risk:** the required serving/diagnostic defects are resolved. Proxy-chain drift and the recorded evaluation limitations remain disclosed risks; no judging-score prediction.

**(d) MVP scope:** keep the agreed scope. CSV remains optional after core verification, paid for with decorative polish rather than tests or submission evidence.

## Verification

| Check | Independently observed result |
|---|---|
| `npm test` | PASS: server **22 files / 514 tests**; client **3 files / 30 tests** |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| `npm run build` | PASS: client type-check/Vite, server compilation and stock-Node smoke including local socket serving |
| `npm --prefix client run lint` | PASS, exit 0 |
| `git diff --check 39c0bc1..HEAD` | PASS |
| Independent static/API response matrix | PASS: **61 response cases**, including S1/S2 and fallthrough/method controls |
| Mid-stream fault injection on asset and fallback page | PASS: both streams cut off without a second response/header mutation |
| Independent hostile diagnostic/scanner probes | PASS: exact-type/fixed-token boundary, non-throwing decoder and **14** scanner cases |
| Google fixed-list comparison | PASS: 17 statuses and 43 selected reasons match the primary definitions linked above |

Probes ran from stdin with installed Node/tsx/Supertest dependencies, synthetic data and temp files/stores. Mid-stream tests temporarily wrapped the file-stream function in the probe process and restored it; no repository source/test file was edited. Only local test sockets and the public Google definition files were accessed. No Gemini/live-site calls, credential/environment-file reads, installations, real-server entry-point execution, live data/reset operations, staging, commits, pushes or deployment. Builds regenerated ignored artifacts. Only this report was authored.

**SHIP — Task 10 S1–S4 are resolved at `35da7fb`; no new findings or required fixes.**
