# Task 02 — Codex review

**Date:** 2 Dec 2026. **Reviewed commit:** `8f44c60` on `main`; base `94ed4a3`. Working tree was clean before review. Read the protocol, brief, earlier Task 00/01 responses, every listed Task 02 file, and plan Task 2. Prior decisions remain accepted.

## Ranked findings

### Blocker

**B1 — Built shared runtime modules cannot be imported by production Node.** `shared/totals.ts:1–2`; package boundary: `package.json:1–12`, `server/tsconfig.json:4–7`, `server/package.json:5`.

The root package has no ESM declaration, so NodeNext compiles the new `shared/*.ts` modules as CommonJS (`exports`/`require`). Their output lands in `server/dist/shared/`, beneath the server package's `"type": "module"`. Node therefore interprets those `.js` files as ESM. After a successful build, a native Node dynamic import of `./server/dist/shared/money.js` fails with **`ReferenceError: exports is not defined in ES module scope`**. A named import of `checkTotals` also fails. Vitest and Vite transform source modules and do not expose this deployment problem. The current health-only server can still start because it does not yet consume these runtime helpers.

**Concrete fix:** align the shared source module declaration with the emitted package scope, for example by explicitly declaring the source package ESM at the appropriate boundary. Check the effect on existing tooling; no framework migration is needed. Rebuild and add a stock-Node smoke check that imports the emitted money, categories, and totals modules and executes them, including totals' import of money. Do not postpone this until the scan endpoint depends on them.

### Should fix

**S1 — Arbitrary letters are silently stripped as a currency prefix.** `shared/money.ts:5`, `:26`, `:42–51`.

Reproduced `toCents("e3") === 300`, `toCents("abc12.30") === 1230`, and `toCents("NaN1.00") === 100`. Both form parsers also accept these malformed strings. The regex accepts any one-to-three letters, rather than recognized currency notation, turning invalid input into a plausible price. This violates the requirement that malformed non-empty form values produce an error.

**Concrete fix:** strip only explicitly supported currency symbols/codes, or validate currency tokens before removing them. Do not treat arbitrary text as a currency. Keep unknown/unsupported notation as `null` plus the later extraction warning, and a form error. Add these counterexamples to tests for all three parsing functions while preserving the intended `S$`, `$`, `SGD`, `RM`, and `MYR` cases.

**S2 — Safe individual amounts can overflow during totals accumulation and falsely match.** `shared/totals.ts:14–16`, `:30–50`.

Every individual amount below is accepted by `toCents` and is a safe integer:

```text
M = toCents("9999999999999.99") = 999999999999999
items = eleven +M lines, eleven -M lines, then +100 cents
exact sum = 100 cents
checkTotals(items, null, null, 98)
→ itemsSumCents: 98, status: "match", diffCents: 0
```

The running Number sum exceeds the safe-integer range before the discounts cancel it. The parser's 13-digit cap protects one conversion, not aggregate arithmetic. These amounts are extreme for a receipt, but the current accepted domain permits the false green match.

**Concrete fix:** use exact internal accumulation, such as BigInt with checked conversion back to the existing number-based result, or detect unsafe arithmetic and produce a documented non-match/error. Cover sums, items-plus-tax comparisons, and difference calculations; never reconcile rounded integers as a match. Add cancellation/order tests and aggregate boundary tests. No stored-money type change is required.

### Nice to have

**N1 — Totals explanations assume SGD for every currency.** `shared/totals.ts:29`, `:33–55`.

This is accurately disclosed in the summary. Resolve it in **Task 3**, when extraction supplies the currency, before displaying explanations for non-SGD receipts. For example, add a backward-compatible currency parameter defaulting to SGD and pass it through to `formatCents`; test MYR matching and mismatch notes. Keep amounts unchanged and preserve the non-SGD warning. A warning alone should not leave an explanation labelled with the app's default currency symbol.

## Review focus answers

### 1. Adversarial money behavior

For inputs in the declared string/number/null/undefined domain, no non-integer, NaN, or unsafe individual `toCents` output was found. Deterministic probes checked **20,000** signed decimal values against a BigInt oracle and round-tripped them through `formatCents` and `toCents`; all passed. Malformed grouping, repeated signs, exponent strings, non-finite numbers, and excess decimal places were rejected in the tested cases. Required blanks error; optional blanks remain null; optional zero remains zero.

Wrong acceptance does occur through S1. Safe individual results also do not imply safe aggregation (S2). `formatCents` works for tested valid safe integer cents, including `Number.MAX_SAFE_INTEGER`; it assumes that domain rather than validating it. Off-domain probes produce `$0.12.5` for `12.5` and `$NaN.NaN` for NaN. These are not parser-produced values; preserve the integer invariant at callers and aggregate boundaries rather than silently rounding them.

### 2. Rulings 1, 2, and 6

Trailing minus is a reasonable explicit negative notation; keep it with its test. Strict comma grouping is the correct conservative choice; keep ambiguous decimal-comma forms rejected. Whole-word category matching is reasonable for a user-overridable suggestion and avoids the demonstrated substring false positives. The added merchant aliases and merchant-first precedence work in the inspected tests/probes. These are implementation judgments, not claims of comprehensive Singapore receipt coverage.

### 3. Totals ordering, basis, and inclusive-tax mismatch

Within small safe integers the implementation follows the agreed ordering; **252** independent combinations passed. Unknown total/items precede matching, items-only matching precedes items-plus-tax, and a mismatch with non-null tax uses the explicit items-plus-tax basis. For items 1000, printed tax 90, total 1001, it returns `diffCents: -89` and explains the 1090 comparison. That is the agreed rule, not evidence of inferred tax exclusivity; it is not re-raised. Subtotal consistency remains informational. S2 concerns arithmetic accuracy, not that policy.

### 4. Currency note timing

Fix during Task 3 as N1, when the normalizer has the currency; record it in the response/plan so it is complete before UI integration. It need not block this task independently of B1/S1/S2.

### Rulings 3–5 and 7–9

- **3:** Reject unrestricted alphabetic prefix stripping (S1). Conservative rejection of documented suffix/parenthesis/sign-placement formats is acceptable for now, provided Task 3 warns and retains null rather than inventing values.
- **4:** Accept the conservative per-value digit cap and negative-zero normalization, subject to aggregate safety in S2. Leading-zero long strings can be rejected conservatively; do not claim the cap is a complete arithmetic guarantee.
- **5:** Accept thousands separators in display.
- **7:** Accept merchant-first matching; it follows the plan. Fixed keyword-table precedence for multiple merchant matches is deterministic and overrideable.
- **8:** Accept null `subtotalMatches` when an item total is unknown; comparing an incomplete sum would be misleading. Update the type comment at `shared/types.ts:29` to mention that null case when next touching it.
- **9:** Accept absolute difference in prose while retaining signed `diffCents` and explicit basis.

## Second-opinion answers

**(a)** Keep the accepted JSON demo store; these findings require no SQLite migration.

**(b)** Keep Gemini for the agreed scope; actual extraction accuracy/cost and account access remain unverified.

**(c)** The production import failure and false money reconciliation would hurt demonstrated technical execution; fix them before extending the AI flow.

**(d)** Keep the MVP; CSV export remains the best optional addition, paid for with decorative polish after correctness and the core flow are verified.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 6 files, 78 tests |
| `npm run build` | PASS; compilation success does not establish Node importability |
| `npm --prefix client run lint` | PASS, exit 0 |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Source probes through installed tsx | 20,000 valid parser/formatter cases and 252 safe totals combinations pass; S1/S2 counterexamples reproduced |
| Native Node import of built shared money module | FAIL: `exports is not defined in ES module scope` |

No browser flow, Render deployment, AI request, real environment-file content, or receipt was accessed. Claude's browser module-import claim was not independently rerun. No installs, dependency changes, script approvals, staging, or commits occurred. Builds regenerated authorized ignored output; scratch probes were piped into Node and left no files. Only this review was authored under `review/`.

**FIX FIRST — Align built shared-module format (B1), reject arbitrary currency prefixes (S1), and prevent unsafe totals arithmetic (S2) before Task 03.**
