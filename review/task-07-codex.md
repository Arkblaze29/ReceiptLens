# Task 07 — Codex review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `4e35089ee65b53e066b82b394f1144af6a853cd5` on `main`, compared with `819718f`. Working tree was clean at review start. Read the protocol, brief, earlier responses/carried decisions, Task 07 summary and listed files, and reviewed the committed increment. No Gemini calls were made.

## Ranked findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Review focus answers

### 1. Singapore calendar boundaries

`computeStats` derives this/last month from `singaporeToday(now)` and handles January by decrementing the year (`server/src/lib/stats.ts:16–20`). Receipt membership uses its explicit date, or the Singapore calendar date of `createdAt` when date is null (`:13,35–36`). UTC month boundaries are not used for either path.

The committed year-boundary/undated tests pass. Independent compiled-module probes checked 144 scenarios: the first of every month in 2024, 2026 and 2027, at 00:00, 00:30, 07:59 and 08:00 SGT. Each included dated receipts and undated creation timestamps immediately before/at Singapore midnight. This/last-month results were correct, including 1 January while UTC was still in December. The documented handling of future receipt dates is consistent with calendar-month filtering.

### 2. Exactly one bucket and exact sums

The loop first excludes non-SGD, then counts missing SGD totals, then sums the remaining receipts (`stats.ts:44–64`). Consequently a non-SGD receipt without a total counts only in `excludedNonSgd`, not twice. `count` and `recent` use all in-range receipts; spending/category/merchant aggregates use only SGD receipts with a non-null total. An explicit zero is a known total, not missing. This precedence is a reasonable resolution of the previously unspecified overlap and supports the requested exactly-one-bucket rule.

All monetary aggregation is BigInt. Conversion to number checks the final overall, category and merchant sums against both safe-integer bounds (`:24–28,69,73,76`); out-of-range results are refused rather than rounded. Intermediate sums can exceed those bounds and cancel exactly before conversion. Independent probes passed the large positive/negative cancellation counterexample in both orders, including category/merchant totals, and confirmed category-only and merchant-only overflow is rejected even when the grand total remains safe. The async route forwards such failures to the existing fixed 500 handler; this does not introduce a new numeric representation into JSON.

### 3. Express 5 range parsing

The route reads `req.query.range`, requires a string, and checks exact membership in `STATS_RANGES` before reading the store (`server/src/routes/receipts.ts`, GET `/stats`). It does not coerce arrays/objects, trim invalid values, ignore case or silently supply a default. Required range is a reasonable documented contract for the planned client.

Fresh HTTP probes against the real Express app rejected missing, empty, unknown, uppercase, repeated, bracket-array, bracket-object, whitespace-prefixed and NUL-suffixed values with JSON `400 VALIDATION_ERROR`. None reached `store.list`. All three valid ranges returned 200. Under the default simple parser, a bracketed key need not become an object; it still fails because it supplies no valid `range`. The summary's equivalent-mutant explanation is sound: `includes` cannot match a non-string array/object, while the explicit type check also narrows the TypeScript type.

## Ordering, grouping, copies and integration

- **Categories:** sums are sorted descending, ties use `CATEGORIES` order, and exact zero-net categories are omitted (`stats.ts:71–74`). Signed/refund amounts are retained. The committed zero/refund test and independent equal-total category-order probe pass.
- **Merchants:** only summed receipts with a nonblank merchant participate. Whitespace is tidied and the key lowercased; the first spelling encountered in the newest-first input is retained. Totals sort descending, then count descending, then name; the result is capped at five (`:56–63,75–78`). Existing grouping/top-five tests pass. Independent probes confirmed a two-receipt merchant wins a total tie over one-receipt merchants, then names break the remaining tie. Unknown merchants still contribute to overall/category spending and receipt counts, as documented.
- **Recent:** filtering creates a new array before sorting with the same exported `newestFirst` used by the receipt list. The five newest in-range receipts include excluded/missing-total entries. `structuredClone` copies the complete recent receipts, including items (`:36,79`). The committed date/timestamp-order and copy tests pass; independent probes confirmed input order is unchanged and mutating a nested recent item does not affect the input.
- **Integration:** stats read the store's queued, copied list without taking the image lifecycle lock; no image mutation is involved. The only store implementation change exports the existing comparator. Receipt validation/currency/privacy rules and Task 06 image-lock/header fixes are unchanged. The production build's stock-Node smoke check now imports/executes compiled stats against the seeded temporary store and passes.

No regression found in the reviewed increment. The documented demo-size whole-store read and merchant-name-only grouping are acceptable within scope. This review does not infer general live-model accuracy, persistence durability or deployed proxy behavior from these offline checks.

## Second-opinion answers

**(a) Storage:** retain the accepted JSON demo store and ephemeral/shared-demo limitations; this read-only stats increment gives no reason for a migration.

**(b) Extraction:** retain Gemini and the injected scanner boundary; this task adds no new live-model or cost evidence.

**(c) Technical Execution risk:** no new architecture concern found; month, exclusion and exact-money behavior have offline evidence. Preserve the planned correction UX and outstanding deployment/proxy verification.

**(d) MVP scope:** keep the agreed scope; CSV remains optional after core verification, funded by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 15 files, 381 tests |
| `npm run build` | PASS: client/server build and compiled shared/Gemini/app/upload/store/validate/stats smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module probes | PASS: 144 SGT boundary scenarios; bucket accounting; exact cancellation; category/merchant overflow rejection; grouping/ties; nested copies/input order |
| Independent Express HTTP probes | PASS: malformed ranges rejected before store reads; all valid ranges accepted |
| `git diff --check HEAD^ HEAD` | PASS |

Every independent HTTP probe used an app with a fake store and an injected scanner that throws if called. No real entry point was started and no request could reach Gemini. No Gemini/external network calls, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Builds regenerated ignored artifacts. Only this report was authored under `review/`.

**SHIP — Task 07 is verified at `4e35089`; no required fixes. Task 08 may start.**
