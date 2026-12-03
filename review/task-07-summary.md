# Task 07: Stats (M2)

## What was done
- **`shared/types.ts`:** `StatsRange` (`"this-month" | "last-month" | "all"`) and `Stats`, matching the plan's interface: `range`, `totalCents`, `count`, `byCategory`, `topMerchants`, `recent`, `excludedNonSgd` and `missingTotal`.
- **`server/src/lib/stats.ts`:** `computeStats(receipts, range, now)` and `STATS_RANGES`.
  - **Months:** a receipt's month is its `date`, or else the **Singapore** date of `createdAt`. "This month" and "last month" are Singapore calendar months of `now`, including the year boundary.
  - **Every receipt in range is exactly one of:**
    - summed (SGD with a total);
    - `excludedNonSgd` (any other currency, with or without a total);
    - `missingTotal` (SGD with no total).
  - `count` and `recent` include all three. `totalCents`, `byCategory` and `topMerchants` include only the summed ones.
  - **Exact sums:** totals are added with BigInt. A sum outside the safe-integer range throws `RangeError`, which answers the fixed 500, rather than being rounded.
  - **`byCategory`:** high to low, ties in category-list order. A category that adds up to zero (e.g. a purchase and its refund) is left out.
  - **`topMerchants`:**
    - the top 5 by total, ties broken by count and then name;
    - grouped ignoring case and spacing, keeping the newest receipt's spelling (tidied);
    - receipts with no merchant are left out of this list, but still count everywhere else.
  - **`recent`:** the 5 newest in range, ordered exactly like the receipt list (`newestFirst`, now exported from `store.ts`). They are copies.
- **`server/src/routes/receipts.ts`:** `GET /api/stats?range=…`.
  - `range` must be exactly one of the three spellings; a missing, empty, repeated, bracketed or differently cased value answers 400 `VALIDATION_ERROR` (`range: must be one of this-month, last-month, all`).
  - Stats are read without the image lock: they're read-only.
- **`server/src/app.ts`:** `AppDeps.now?` (a clock for tests; real time by default).
- **`server/scripts/smoke-dist.mjs`:** the compiled `stats.js` is run against the seeded temp store.
- **`server/test/stats.test.ts`:** 22 tests.

## Why: decisions and deviations
- **No receipt is counted twice.** A non-SGD receipt with no total counts as non-SGD only; `missingTotal` counts only SGD receipts. The plan doesn't say which bucket wins. This choice keeps `count = summed + excludedNonSgd + missingTotal`, so the dashboard can explain every receipt.
- **Receipts with no merchant are left out of `topMerchants`.** An "Unknown" bar would mix unrelated shops.
- **`range` is required,** with no default. The client always sends it, and a typo should be visible rather than silently becoming "this month".
- **Sums too large to be exact are refused.** Each receipt is already capped at a safe integer when saved, but sums aren't. This follows the BigInt rule in `checkTotals` (review task-02 S2): never a rounded figure.

## Verification (run in this session; actual output)
- **Test-first:** the new file failed first (missing module).
- **Suite:** `npm test` → `Test Files 15 passed (15)`, `Tests 381 passed (381)`.
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → `smoke-dist: OK (... store, validate, stats)`.
- **Lint:** `npm --prefix client run lint` → exit 0.
- **Whitespace:** `git diff --check` → clean.
- **Mutation checks:** 14 of 15 killed; the files were restored byte for byte afterwards.
  - The killed mutants: UTC month for undated receipts; UTC `now`; no year rollover; non-SGD summed; a null total treated as zero; case-sensitive merchants; no spacing tidy; zero categories kept; categories in ascending order; a top 6; `recent` unsorted; no exact-sum guard; `recent` not copied; a case-insensitive `range`.
  - **The survivor:** dropping `typeof range !== "string"`. It's an equivalent mutant: `includes` never matches an array or object, so a repeated or bracketed `range` still answers 400. The check is there for TypeScript's type narrowing.
- **Dev server:**
  - `GET /api/stats?range=this-month` → `totalCents 3100`, `count 2`, Groceries 2180 and Dining 920, the 2 merchants, and the recent receipts.
  - `?range=week` → the 400 above.
- No Gemini calls.

## Known gaps / risks
- **Merchant grouping is by tidied name only.** "Kopi Corner" and "Kopi Corner (Tampines)" are separate merchants.
- **Stats read the whole store on every request.** That's fine for a demo-sized JSON file.
- **A receipt dated in the future** (the scan warns about one) counts in its own month. It doesn't appear in "this month" unless it falls in this month.

## Review focus (questions for Codex)
1. Are the month boundaries right for every `now`, including 1 January and times between 00:00 and 08:00 Singapore time (when UTC is still on the previous day)?
2. Is the rule of exactly one bucket per receipt (summed, `excludedNonSgd`, `missingTotal`) sound for the dashboard? Is anything double-counted or lost?
3. Is the `range` parsing strict enough under Express 5's query parser?

## Files to review
- `shared/types.ts` (`StatsRange`, `Stats`)
- `server/src/lib/stats.ts`, `server/src/lib/store.ts` (`newestFirst` export only)
- `server/src/routes/receipts.ts` (the `/stats` route), `server/src/app.ts` (`now`)
- `server/scripts/smoke-dist.mjs`
- `server/test/stats.test.ts`
