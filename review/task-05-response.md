# Task 05: response to Codex round 1

Reviewed state: `1b17609`. Verdict received: FIX FIRST (S1–S3). All three findings are accepted and fixed. None needs a decision from Shang.

## S1: prefix matches delete genuine items. **Accepted**
The finding is correct. On a single-item receipt the item necessarily equals the total, so name prefix + equal amount proves nothing. My summary's claim that the amount check protects "Tax-free voucher" was wrong.

**Fix** (`server/src/lib/gemini.ts`): `REPEATED_LINES` becomes `SUMMARY_LINES`, with two patterns per field:
- **`label`:** the **whole** name is the summary label. Only these extras are allowed after it: a rate (`9%`, `@ 9%`), an `(Inclusive)`/`(Excl.)` note, a currency (`SGD`, `(SGD)`, `S$`, `$`, `MYR`, `RM`) and a colon. A leading rate is also allowed for tax (`9% GST`).
  - Only a label match with an equal amount is dropped, with the existing "Left out … repeats the printed …" warning.
- **`startsWith`:** the old prefix test.
  - A prefix match with an equal amount is now **kept**, with the warning `"<name>" has the same amount as the printed <field>: check it isn't a repeat of it`. This is the "ambiguous → retain and warn" behaviour Codex asked for.

**Regressions** (`server/test/gemini.test.ts`):
- These are kept and warned, never "Left out": `Total Gym pass` = total; `Subtotal workbook` = subtotal; `Tax-free voucher` = tax.
- A single `Total Gym pass` receipt still reconciles (`match`, `subtotalMatches: true`).
- New positive drops: `GST @ 9%`, `9% GST`, `Sub Total:`, `GRAND TOTAL`, `TOTAL (SGD)`, `Total S$`.
- All the earlier drop tests still pass unchanged: `GST 9%`, `Subtotal`, `SUBTTL`, `Sub-Total`, `TOTAL`, `Tax`, `GST 9% (Inclusive)`.

## S2: Unicode card digits survive. **Accepted**
Reproduced: JavaScript's `\d` is ASCII-only.

**Fix:** `stripCardDigits` now uses `\p{Nd}` in Unicode mode (`/u`), both for the digit that starts a match and for the digits after it. Every match begins at a decimal digit of any script, so no `\p{Nd}` character can survive; the regression asserts exactly that.

I didn't add NFKC normalisation. Codex listed it as "where useful", and no test needs it: digits are already covered, and full-width letters in a card type are harmless.

**Regressions:**
- `VISA １２３４` → `VISA`
- `MASTER ١٢٣٤` → `MASTER`
- `AMEX **** ４２４２` → `AMEX`
- mixed `VISA 12٣٤` → `VISA`
- Each case also asserts the result has no `\p{Nd}`.
- `١٢٣٤` alone → `null`.
- The ASCII cases from the previous commit still pass.

Unrecognised mask characters such as `○○○○` can remain, as Codex noted. They carry no digits, so they stay out of scope.

## S3: product names suppress a genuine subtotal warning. **Accepted**
Reproduced the `Rounding decimals workbook` case.

**Fix** (`shared/totals.ts`): `AFTER_SUBTOTAL` is anchored at both ends and must match a complete adjustment label:
- an optional leading rate, then `service charge` or `svc chg` (dots allowed), then an optional rate, in brackets or not;
- or `rounding`, with an optional `cash` before it and `adj`/`adjustment` after it;
- then an optional colon.

The trailing-only rule and the BigInt arithmetic are unchanged.

**Regressions** (`server/test/totals.test.ts`):
- These keep `subtotalMatches: false` and the subtotal note, while the total still matches: `Rounding decimals workbook`, `Service charge waiver card`, `Pre-rounding ruler`.
- New positive labels: `Svc. Chg. 10%`, `Service Charge (10%)`, `Cash Rounding`, `Rounding Adj.`.
- The live labels still pass: `SVC CHG 10%`, `10% Service Charge`, `Service charge`, `Svc Chg`, `Rounding`.

## Review-focus answer 3 (Dining keywords)
No change is required. I softened the comment in `shared/categories.ts`: a service charge line is now "a strong hint of a sit-down meal (a suggestion; the user can change it)", not "means dine-in". A restaurant-equipment supplier being suggested as Dining is an editable suggestion.

## Verification (re-run after the fixes)
- **Test-first:** the 13 new tests failed before the fixes, each for the reason Codex gave.
- **Suite:** `npx vitest run` → `Test Files 10 passed (10)`, `Tests 293 passed (293)`.
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → client built; `smoke-dist: OK (... dist gemini, app, upload)`.
- **Lint:** `npm --prefix client run lint` → exit 0.
- **Whitespace:** `git diff --check` → clean.
- **Mutation checks.** All were killed; the files were restored byte for byte afterwards.

  | Mutant | Result |
  |---|---|
  | S1: drop on a prefix match | 4 failed |
  | S1: no warning when kept | 3 failed |
  | S1: no leading rate on tax | 1 failed |
  | S1: no currency qualifier | 2 failed |
  | S2: ASCII `\d` only | 5 failed |
  | S3: keyword anywhere | 10 failed |
  | S3: no end anchor | 2 failed |

- No Gemini calls. The live results in NOTES.md are unchanged by these fixes:
  - Receipt A's GST line is `GST 9%`, which still matches the whole-label rule.
  - Its service charge, `SVC CHG 10%`, still matches the adjustment label, as do the live `10% Service Charge` lines on B and C.

## Files changed
- `server/src/lib/gemini.ts`
- `shared/totals.ts`
- `shared/categories.ts` (comment only)
- `server/test/gemini.test.ts`
- `server/test/totals.test.ts`
- `NOTES.md` (Bugs fixed: S1–S3)
- `review/task-05-codex.md` (Codex's review, uncommitted until now)
- this response
