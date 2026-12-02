# Task 02 — Codex second-round review

**Date:** 2 Dec 2026. **Committed state:** `85b10f0` on `main`; preceding reviewed state `8f44c60`. Working tree was clean at review start. Read the protocol, brief, first review, response, all requested implementation/tests, and committed diff.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none newly introduced.

## Per-ID resolution

| ID | Status | Verified evidence |
|---|---|---|
| B1 | **RESOLVED** | `shared/package.json:3` explicitly declares ESM. The rebuilt shared modules now import and execute under stock Node, including `totals.js` → `money.js`. `server/package.json:11` runs `scripts/smoke-dist.mjs` after compilation. The smoke script imports all three runtime modules and exercises parsing, formatting, categorization, and the service-charge totals explanation (`server/scripts/smoke-dist.mjs:6–17`). Root build passes with `smoke-dist: OK`. |
| S1 | **RESOLVED** | `shared/money.ts:5–7` restricts stripped notation to the documented codes/symbols. Independent probes reject `e3`, `abc12.30`, `NaN1.00`, `x5`, `US$5`, `USD 5.00`, and `S 5` in `toCents` and both form parsers. The intended `S$`, `$`, `SGD`, `RM`, and `MYR` inputs still produce 1230 cents for 12.30. Regression coverage is present in `server/test/money.test.ts:53–76`. Unsupported currencies are conservatively rejected, not converted. |
| S2 | **RESOLVED** | `shared/totals.ts:27–35` validates present inputs and accumulates exactly in BigInt. Checked conversion protects sums, items-plus-tax, and differences (`:60–78`). The original eleven-positive/eleven-negative cancellation example now returns `itemsSumCents: 100`, `status: "mismatch"`, `diffCents: -2` against total 98 in three independently tested orders. Unsafe sum/tax/difference and invalid numeric inputs return `unknown`; the exact safe boundary still matches. Regressions are present at `server/test/totals.test.ts:82–128`. |
| N1 | **TRACKED — Task 3** | Plan Task 3 **Step 5b, line 169** specifies a default-SGD currency argument, propagation from extraction, MYR match/mismatch tests without `$`, and preservation of amounts and the non-SGD warning. This is deliberately pending, not claimed implemented. |

Ruling 8's comment is corrected at `shared/types.ts:29`: `subtotalMatches` is null when a printed subtotal is absent or any item total is unknown. No stored-money type change or dependency change was introduced by these fixes.

## ESM compatibility checks

Vitest and the production client/server build pass after the package-scope change. Independently imported the built money, categories, and totals modules using native Node ESM and executed the original counterexamples successfully.

The existing Vite server at `localhost:5173` returned HTTP 200 for all three shared source modules and the transformed totals-to-money dependency. Executed the served transformed modules in Node using data URLs, rewriting totals' dependency to the served money module; parsing, categorization, and exact cancellation behavior passed. This verifies the dev serving/transformation path after the ESM change. It is not a browser UI/DOM check, and no browser interaction was performed.

## Second-opinion answers

**(a)** Keep the accepted JSON demo store; no storage change is warranted.

**(b)** Keep Gemini for the agreed scope; accuracy, cost, quota, and account access remain unverified until the AI tasks.

**(c)** The runtime-import and money-reconciliation findings are resolved; no new architecture concern was introduced.

**(d)** Keep the MVP; CSV remains optional, funded by trimming decorative polish after the core flow is verified.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 6 files, 100 tests |
| `npm run build` | PASS: client, server compilation, stock-Node smoke check |
| `npm --prefix client run lint` | PASS, exit 0 |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent native Node probes | PASS: imports, malformed/supported prefixes, cancellation orders, overflow and invalid-input boundaries |
| Running Vite dev modules | PASS: HTTP serving, transformation, and execution of served pure-module code as described above |

No packages were installed, install scripts approved, dependencies changed, environment-file contents read, or AI calls made. No files were staged or committed. Authorized builds regenerated ignored output; scratch probes left no files. Only this report was authored under `review/`. The response's pre-commit wording is historical; Git confirms the reviewed fixes are committed.

**SHIP — Task 02 fixes are verified at `85b10f0`; Task 03 can start, carrying tracked N1 into Step 5b.**
