# Task 05: Live test with real receipts (M1 close)

## What was done
- **Live evaluation.** Ran `POST /api/scan` against the real `gemini-3.5-flash-lite`:
  - 4 real receipts supplied by Shang, kept in `Receipts/`. That folder is gitignored and never committed.
  - 1 fictional adversarial receipt and 1 fictional blurred receipt, both in `docs/eval/` as HTML sources plus the rendered PNGs.
  - Results are in `NOTES.md`, "Live evaluation (Task 5, 3 Dec)", before and after the fixes.
- **Four problems found live.** Shang approved fixing all four inside Task 5 ("Fix now, in Task 5"):
  1. **A cut-off date was completed with a guessed day.**
     - Change: a prompt rule to return null for the date if any part of it is cut off or unreadable.
     - **Not fixed live:** the re-scan still guessed a different day.
  2. **GST was listed as an item.**
     - Changes: a prompt rule, and a deterministic guard in `normaliseExtraction`. The guard (`REPEATED_LINES`) drops an item whose name starts with subtotal/tax/GST/VAT/SST/total **and** whose amount equals the printed field of that kind. Each drop adds a warning.
     - Fixed live.
  3. **False "Items don't add up to the printed subtotal" on service-charge bills.**
     - Change: `checkTotals` also compares the subtotal against the items before any **trailing** service-charge or rounding lines (`AFTER_SUBTOTAL`).
     - Fixed live (A and C).
  4. **Restaurants were suggested as Other.**
     - Change: Dining keywords `restaurant`, `bistro`, `swensen`, `swensens`, `service charge` and `svc chg`. "cafe" was left out because the plan's Task 2 test requires "Unknown Cafe" → Other.
     - Fixed live.
- **Found in the re-scan:** the 422 message had a doubled full stop ("…at all.."). The route now strips trailing full stops and whitespace from the issue text.
- **`.gitignore`:** adds `Receipts/` (Shang's decision).
- **No card digits saved (Shang's decision, 3 Dec, overrides plan line 154).**
  - `maskCardNumbers` (kept the last 4) is replaced by `stripCardDigits`, which removes every card number, masked or partial: "VISA ****1234" → "VISA", "MASTER 6231" → "MASTER", "XXXX-XXXX-1005" → gone, "**** 1234" → null.
  - The prompt and the schema description now ask for the type only.

## Why: rulings and deviations
- **The GST guard needs a name match and an equal amount.** A name match alone would drop real items such as "Tax-free voucher"; the word boundary also keeps "Taxi" in. An equal amount alone would drop a real item that happens to cost the same as the tax. A dropped line is never silent, because a warning is added.
- **Subtotal: only trailing adjustments are excluded.** A service charge printed in the middle of the items is not assumed to follow the subtotal. `subtotalMatches` is true if either the full sum or the sum before the trailing adjustments matches. The totals reconciliation itself is unchanged.
- **The date problem has no server-side fix.** The server can't tell a guessed day from a printed one, so the user catches it on the verify screen (Task 8). It is recorded as an open model limitation, not as fixed.
- **Privacy:**
  - NOTES.md redacts card digits, bill numbers, customer and staff names.
  - The scanned copies in `uploads/` and the scan JSONs in the scratchpad were deleted after recording.
  - The earlier NOTES claim that no personal details were extracted was wrong and has been corrected. `paymentMethod` held the card's last 4 digits; Shang decided to drop them, and the change is above.
  - Side effect: any digits in a payment method are removed, including ones that aren't card numbers (e.g. a voucher number). Accepted: the type is what the dashboard needs.

## Verification (run in this session; actual output)
- **Test-first:** 18 new tests failed before the implementation. The 422 test failed first too (1 failed / 49 passed).
- **Full suite:** `npx vitest run` → `Test Files 10 passed (10)`, `Tests 271 passed (271)`.
- **Payment digits:** 9 tests failed before `stripCardDigits`. Mutants: no leading-mask group → 1 failed; no space collapse → 1 failed; prompt keeps last 4 → 1 failed. A standalone-mask strip survived, so it was removed as unneeded.
- **Type check:** `npm run typecheck` → clean.
- **Build:** `npm run build` → client built; `smoke-dist: OK (... dist gemini, app, upload)`.
- **Lint:** `npm --prefix client run lint` → clean.
- **Mutation checks.** The files were restored byte for byte afterwards, and the suite passed 262/262 (before the 422 test was added).

  | Mutant | Result |
  |---|---|
  | drop any tax-named line regardless of amount | 2 failed |
  | remove the `\b` from the tax pattern | 1 failed |
  | no guard at all | 7 failed |
  | exclude service charge anywhere, not just trailing | 1 failed |
  | no subtotal exclusion | 6 failed |
  | remove the service-charge Dining keywords | 2 failed |
  | remove the date prompt rule | 1 failed |

- **Live re-scan** (6 Gemini calls, 2.1–7.5 s each, primary model, no fallback): see the NOTES table. The blurry receipt returned `422 UNREADABLE`.

## Known gaps / risks
- **Date (problem 1):** the guessed date is still open. A future model may behave differently.
- **Receipt B:** items are still misaligned by `**SKIP**` lines. The check now reports "unknown" because those lines have null prices; before the fix it reported a mismatch. Either way it's flagged, never a false match.
- **Small sample:** 4 real receipts and 2 fictional ones. The guard patterns are tuned to Singapore receipts.
- **Prompt rules can only be checked offline,** by their presence in the request (`gemini-transport.test.ts`). Whether they work is shown only by the live table.

## Review focus (questions for Codex)
1. Can the `REPEATED_LINES` guard drop a genuine item? Think of names like "Total Gym pass" whose amount equals the printed total, and whether a warning is enough in that case.
2. Is excluding only trailing adjustments in `checkTotals` sound? Can it turn a real subtotal mismatch into a match?
3. Are the new Dining keywords too broad? For example, "restaurant" in a supplier's name.
4. Is the live evaluation in NOTES.md honest and fully redacted?
5. Can a card number get past `stripCardDigits` (other mask characters, separators)? Does it damage legitimate payment types?

## Files to review
- `server/src/lib/gemini.ts`: prompt lines, `REPEATED_LINES`, guard in `normaliseExtraction`, `stripCardDigits`
- `server/src/routes/scan.ts`: the 422 message
- `shared/totals.ts`, `shared/categories.ts`, `shared/types.ts`
- `server/test/gemini.test.ts`, `gemini-transport.test.ts`, `totals.test.ts`, `categories.test.ts`, `scan.test.ts`
- `NOTES.md` (Live evaluation), `.gitignore`, `docs/eval/*`
