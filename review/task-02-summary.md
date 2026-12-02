# Task 02: Shared types, money, categories, totals (M1)

**Date:** 2 Dec 2026 · **Author:** Claude Code · **Milestone:** M1 · **Base commit:** the Task 01 SHIP state, `add2976` (plus the uncommitted Task 01 round-3 review files). Nothing from this task is committed yet.

## What was done

| File | Purpose |
|---|---|
| `shared/money.ts` | `toCents`, `parseMoneyInput`, `parseOptionalMoneyInput`, `formatCents`: integer cents and string parsing only |
| `shared/categories.ts` | `CATEGORIES` (the exact agreed list), `type Category`, `suggestCategory(merchant, itemNames)` |
| `shared/totals.ts` | `checkTotals(items, subtotal, tax, total)` → `TotalsCheck`, following the plan's ordered rule |
| `shared/types.ts` | Adds `LineItem` and `TotalsCheck`, and re-exports `Category` |
| `server/test/money.test.ts` | 36 tests |
| `server/test/categories.test.ts` | 14 tests |
| `server/test/totals.test.ts` | 14 tests |

(Counts are from the vitest JSON reporter. The other 14 tests are Task 01's, for 78 in total.)

## Why: rulings and deviations from the plan

1. **`toCents` accepts a trailing minus** (`"2.00-"` → −200). Some Singapore receipts print discounts this way. The plan said "negative allowed" without saying where the minus goes. *Cost if wrong:* small. An amount with a stray trailing hyphen would read as negative, but the user sees it in the verify form.
2. **Strict thousands grouping.** `"1,234.50"` is accepted, but `"12,30"` (a European decimal comma) and `"1,23.00"` → `null`. The plan only said "strips thousands commas". Stripping commas blindly would turn `"12,30"` into 1230 cents, a 100× error. This rejects it instead.
3. **The currency prefix is at most 3 letters plus an optional `$`** (`S$`, `$`, `SGD `, `RM`, `MYR`). Currency text *after* the number (`"12.30 SGD"`) → `null`. Gemini is asked for amounts as printed, and currency goes in its own field, so this should be rare.
4. **Overflow guard:** a whole-number part longer than 13 digits → `null`, which keeps `whole*100` well inside `Number.MAX_SAFE_INTEGER`. `-0` is returned as `0`.
5. **`formatCents` adds thousands separators** (`$1,234.50`). The plan's examples were all under $1,000, so this is consistent with them.
6. **Keyword matching uses whole words** (regex `\b…\b`, case-insensitive). The plan didn't specify, and plain substring matching gave false positives: "Community" contains "unity", which would mean Health, and "Shellfish" contains "shell", which would mean Transport. Both are now tested. I added the variant keywords `comfortdelgro`, `mcdonalds` and `donki` so that whole-word matching still catches "ComfortDelGro" and "McDonalds". *Cost if wrong:* a few merchants that substring matching would have caught are suggested as "Other", and the user overrides that with one tap.
7. **The merchant wins over items;** items are only checked if the merchant matches nothing (tested).
8. **`subtotalMatches` is also `null` when any item total is null.** The plan said `subtotal === null ? null : itemsSum === subtotal`, but an items sum with unknown lines isn't meaningful. This only affects the informational field; `status` is already `unknown` in that case.
9. **Mismatch notes show the absolute difference** ("off by $10.00"). `diffCents` keeps its sign, as specified (`total − items − tax`).

## Verification (run in this session; actual output)

- **TDD:** the three test files were written first. `npx vitest run` → `FAIL test/{money,categories,totals}.test.ts` (the modules didn't exist), with the 14 existing tests still passing. After the implementation → **`Test Files 6 passed, Tests 78 passed`** on the first run.
  - *Caveat:* the failure was at module level (missing modules), so I never watched an individual assertion fail. All the assertions passed on the first implementation.
- `npm test` (root) → `Test Files 6 passed (6)`, `Tests 78 passed (78)`.
- `npm run build` → exit 0. `server/dist/shared/` now contains `categories.js`, `money.js`, `totals.js` and `types.js`. The client's `tsc -b` type-checks `../shared` too.
- `npm --prefix client run lint` → exit 0. `npm --prefix server run typecheck` → exit 0.
- **Runtime shared import in the browser** (Codex's carried-forward point from Task 01): in the Vite dev page I ran `await import('/@fs/C:/AI OpenBuild/shared/money.ts')`, plus the same for `totals.ts` and `categories.ts`. It returned:
  - `toCents('S$1,234.50') = 123450`;
  - `formatCents(123450) = "$1,234.50"`;
  - `checkTotals(service-charge case).status = "match"`;
  - `suggestCategory('NTUC FairPrice') = "Groceries"`.

  This proves Vite serves and transforms runtime modules from `shared/`, including `totals.ts` → `money.js` resolving to `.ts`. The page still showed "API: ok". No client component imports these modules yet; Task 8 will.

## Known gaps / risks

- **`toCents` rejects some real-world printed forms:** a currency suffix, parentheses for negatives (`(2.00)`), `S$-2.00` (minus after the symbol), and amounts with spaces as thousands separators. Each gives `null` plus, in Task 3, a warning, so the user types it in. The rule is to never guess.
- **The keyword list is small and Singapore-specific.** The suggestion is only a pre-fill; the user can always override it.
- **`suggestCategory` checks categories in a fixed order,** so a merchant matching two categories gets the first one (e.g. Groceries before Transport). No test merchant hits this yet.
- **Mismatch notes always use SGD formatting**, because `checkTotals` doesn't receive the currency. Non-SGD receipts are already flagged by a warning in Task 3. A small follow-up would be to pass the currency into `checkTotals`.

## Review focus: questions for Codex

1. Can any input make `toCents` return a non-integer, `NaN`, an unsafe integer, or a wrong value instead of `null`? Probe it adversarially.
2. Are rulings 1, 2 and 6 (trailing minus, strict grouping, whole-word keywords) the right calls for Singapore receipts?
3. Does `checkTotals` match the plan's ordered rule, including how `basis` and `diffCents` behave on a mismatch when tax is printed but the receipt is tax-inclusive?
4. Should the currency-unaware note (last gap above) be fixed now or in Task 3?
5. Second-opinion questions (a)–(d), briefly.

## Files to review

- `shared/money.ts`, `shared/categories.ts`, `shared/totals.ts`, `shared/types.ts`
- `server/test/money.test.ts`, `server/test/categories.test.ts`, `server/test/totals.test.ts`
- The plan's Task 2 section in `docs/superpowers/plans/2026-12-02-receiptlens.md`, for comparison
