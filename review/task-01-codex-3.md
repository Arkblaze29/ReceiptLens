# Task 01 — Codex round-3 review

**Date:** 2 Dec 2026. **Committed state reviewed:** `add2976` on `main`. Working tree was clean before this review. Scope: verify round-2 S2 and check for regressions introduced by its fix.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Resolution

| ID | Status | Evidence |
|---|---|---|
| S2 | **RESOLVED** | `server/src/errors.ts:26–35` uses a private `Map`; `:45` uses `.get()` after checking the type is a string. Inherited names no longer match parser entries. `:50–51` returns the fixed `INTERNAL_ERROR_BODY` for unknown errors. `server/test/error-handler.test.ts:25–42` covers eight fallback cases, including all four reported inherited names, a plain error, an unknown type, a server stream error, and a thrown string. |

`server/src/app.ts:24` mounts the exported four-argument `errorHandler` after API routes. The refactor preserves the `HttpError` branch and all eight parser mappings; the committed diff shows no change to their status, code, or message literals.

## S1 behavior preserved

The existing request-error tests pass. Independent probes against the rebuilt application also verified exact response bodies and JSON content types:

| Input | Status / code | Fixed message |
|---|---|---|
| Malformed JSON | 400 / `BAD_JSON` | Request body is not valid JSON. |
| JSON exceeding 1 MB | 413 / `PAYLOAD_TOO_LARGE` | Request body is too large. |
| Unsupported charset | 415 / `UNSUPPORTED_ENCODING` | Request body must be UTF-8 JSON. |
| Unsupported content encoding | 415 / `UNSUPPORTED_ENCODING` | Unsupported Content-Encoding. |

Six independent fallback probes verified `constructor`, `toString`, `__proto__`, `hasOwnProperty`, `unknown.type`, and `stream.encoding.set`. Every response was JSON 500 with the literal body `{"error":{"code":"INTERNAL","message":"Something went wrong on the server."}}`, asserted independently of the exported constant, without the fictional error detail. No handler exception recurred.

## Second-opinion answers

**(a)** Keep the agreed JSON demo store; no new storage issue was introduced.

**(b)** Keep Gemini for the planned scope; extraction accuracy, cost, quota, and account access remain unverified.

**(c)** No new architecture concern arose from extracting and testing the handler.

**(d)** Keep the MVP; CSV remains optional, funded by trimming decorative polish after the core flow works.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 3 files, 14 tests |
| `npm run build` | PASS: client and server |
| `npm --prefix client run lint` | PASS, exit 0 |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent Supertest checks | PASS: 6 fallback probes and 4 exact-message parser probes |

Read the updated commit → re-review → SHIP protocol, brief, round-2 review/response, actual committed handler/application/tests, and commit diff. The response's uncommitted wording is historical; Git confirms the fix is committed. No deployment, browser, AI, or real environment-file checks were performed. No installations, dependency changes, script approvals, staging, or commits occurred. Authorized builds regenerated ignored output; only this report was authored under `review/`.

**SHIP — Task 01 is verified at commit `add2976`; Task 02 can start.**
