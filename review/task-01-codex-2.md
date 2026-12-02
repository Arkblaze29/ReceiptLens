# Task 01 — Codex second-round review

**Date:** 2 Dec 2026. **Reviewed commit:** `2719db0` on `main` (base `bd1aa7d`). Working tree was clean at the start. Scope is the response's parser-error and summary changes; earlier decisions remain accepted.

## Ranked new findings

### Blocker

None.

### Should fix

**S2 — Parser lookup accepts inherited object properties and can throw inside the error handler.** `server/src/app.ts:9`, `:45–47`.

`PARSER_ERRORS` is an ordinary object. Looking up an unknown string such as `constructor`, `toString`, or `__proto__` returns an inherited value rather than `undefined`. That value is truthy, so the handler calls `res.status(undefined)` and throws instead of returning the generic JSON 500.

**Reproduction:** extracted the actual compiled error middleware from `createApp().router.stack` and mounted it in a temporary, in-memory Express harness. Injected `Object.assign(new Error("FICTIONAL_REVIEW_ERROR"), { type: "constructor" })`; repeated for `toString` and `__proto__`. Each produced `Invalid status code: undefined. Status code must be an integer.` in a downstream diagnostic catcher. The harness's diagnostic status 599 was test instrumentation, not an application status. An ordinary error, `unknown.type`, and both `stream.*` types correctly returned generic 500 JSON.

This is an introduced unknown-error fallback defect, not a demonstrated remote exploit: the installed JSON parser does not emit those collision names. **Concrete fix:** require an own-property match with `Object.hasOwn(PARSER_ERRORS, err.type)` before indexing, or use a `Map`/null-prototype dictionary. Add a regression for an inherited-key collision and an ordinary unknown error, asserting the exact fixed `INTERNAL` JSON response. The existing error middleware can be exercised in a test harness without adding a production test route or changing `AppDeps`.

### Nice to have

None newly raised.

## Per-ID resolution table

| Original ID | Resolution | Verified evidence |
|---|---|---|
| S1 | **RESOLVED** | `server/src/app.ts:10–17`, `:45–51` maps the original parser failures using fixed messages and retains a generic fallback. Actual probes now return oversize **413 PAYLOAD_TOO_LARGE**, unsupported charset/content encoding **415 UNSUPPORTED_ENCODING**, and malformed JSON **400 BAD_JSON**, all as JSON without the synthetic body marker. `server/test/request-errors.test.ts:9–50` adds all four regressions and checks status, JSON content type, error code/message type, marker absence, and absence of stack frames. These six total repository tests pass. The new lookup-collision defect is tracked separately as S2. |
| N1 | **RESOLVED** | `review/task-01-summary.md:11`, `:26`, `:51` removes the claimed server/client exact-pinning distinction and explains lockfile resolutions and `npm ci`. The manifests still use ranges; dependencies were not changed for this correction. |

## Parser mapping and fallback verification

Read the installed **body-parser 2.4.0** and `raw-body` source, rather than relying on the response's list:

- `body-parser/lib/read.js` emits `charset.unsupported`, `encoding.unsupported`, `entity.verify.failed`, and `entity.parse.failed`; `raw-body` emits `entity.too.large`, `request.aborted`, `request.size.invalid`, and the two server-side `stream.*` errors. The table's names match these sources.
- The URL-encoded parser emits `parameters.too.many` and `querystring.parse.rangeError`; URL-encoded middleware and verification callbacks are not enabled in this skeleton. The table is not an exhaustive mapping of all possible errors in every parser configuration. This does not undermine the current JSON regression fix.
- All mapped response statuses, codes, and messages are literals from the table. Arbitrary `err.message`/`err.status` are not reflected to the client through this path. `HttpError` remains the separate intentional application-error path.
- The actual fallback returns the exact fixed 500 body for a plain error, `unknown.type`, `stream.encoding.set`, and `stream.not.readable`. S2 identifies the exception to that fallback. The unchanged console logger still prints an unexpected error's message; safe SDK logging remains work for the AI tasks, not a new issue in this round.

The deferred route-level generic-500 regression is present in **plan Task 4, line 186**, including a plain scanner error and absence of its fictional detail from the response. It remains an unimplemented future acceptance case; the in-memory probes above independently exercised the current fallback now.

## Second-opinion answers

**(a)** Keep the accepted JSON demo store; no storage change is warranted by this round.

**(b)** Keep Gemini; accuracy, cost, quota, and account access remain unverified until the AI tasks.

**(c)** No architecture change is needed; fix the small fallback regression and retain the existing scope.

**(d)** Keep the MVP; CSV export remains optional in exchange for decorative polish after the core flow is verified.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 2 files, 6 tests |
| `npm run build` | PASS: client build and server compilation |
| `npm --prefix client run lint` | PASS, exit 0 |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent Supertest probes | Original four parser cases pass; ordinary unknown/server-stream errors return fixed JSON 500; inherited-key types throw inside the handler |

Read the protocol, brief, first review, response, revised summary, relevant plan entry, actual handler/tests, and installed parser source. No installs, script approvals, dependency changes, real environment-file reads, AI calls, staging, or commits were performed. Authorized builds regenerated ignored artifacts. Only this report was authored under `review/`. The summary/response's pre-commit wording is historical; Git confirms Task 01 is now committed.

**FIX FIRST — Resolve new S2's inherited-property lookup and add regression coverage before starting Task 02; original S1 and N1 are resolved.**
