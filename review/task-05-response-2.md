# Task 05: response to Codex round 2

Reviewed state: `88c0502`. Verdict received: FIX FIRST (new S4); S1–S3 RESOLVED. S4 is accepted and fixed. Nothing needs Shang.

## S4: payment-mask regex backtracks catastrophically. **Accepted**
The finding is correct. `(?:[*•#xX]{2,}[\s-]*)*\p{Nd}` nests a repetition inside a repetition and then requires a digit. On a run of mask characters with no digit, the engine tries every way of splitting the run into groups of 2 or more.

- **Reproduced:** the new test ran Codex's 48-`X` case against the old regex, and the child process was killed at its 15 s deadline (`expected 'SIGTERM' to be null`).
- **A cap wouldn't help:** `text()` caps the string only after sanitising. Even a cap of 200 characters would still allow a run of 48 X's, so I didn't rely on one, as Codex advised.

**Fix** (`server/src/lib/gemini.ts`, `stripCardDigits`): the single backtracking regex is replaced by a pass over the words, and no regex in it has nested repetition:
1. Split on whitespace (`/\s+/`).
2. In each word, remove every Unicode decimal digit (`/\p{Nd}/gu`). This keeps S2's any-script rule.
3. Drop the word if what's left is only mask characters and dashes (`/^[*•#xX-]*$/`, a single anchored character class) **and** either it held a digit or it contains a mask of two or more characters (`/[*•#xX]{2}/`).
4. Join the kept words with single spaces. `text()` then trims, caps at 200 characters and turns an empty result into null, as before.

Every step reads each character a bounded number of times, so the work is linear in the input length.

**Behaviour is preserved.** All the earlier payment tests pass unchanged:
- `VISA 4111 1111 1111 1234`, `MC 5500-0000-0000-0004`, `VISA ****1234`, `MASTER 6231`, `AMEX XXXX-XXXX-XXXX-1005` and `Mastercard •••• 4242 (contactless)` give the type only;
- `NETS` and `VISA / MASTER` are unchanged;
- `**** 1234` gives null;
- all the S2 full-width, Arabic-Indic and mixed-script cases pass, with no `\p{Nd}` in the result.

One deliberate side effect: a mask with no digits, such as `VISA ****`, now loses the mask and gives `VISA`. Before, the mask was kept. It holds no digits, so either result is safe.

**Regression** (new `server/test/payment-perf.test.ts`):
- **How it runs:** the real `normaliseExtraction` runs in a separate Node process (`node --import tsx`), with a 15 s hard deadline on the process. Inside the child, each case is timed around `normaliseExtraction` alone and must finish within 250 ms.
- **Why a child process:** a backtracking sanitizer makes the child time out and the test fail, instead of hanging vitest.
- **Cases:**
  - Codex's `VISA` + 48 `X`;
  - 5,000 `X`;
  - 5,000 `*`;
  - 8,000 mixed `•X#*`;
  - 9,000 characters of `XX-`;
  - 3,000 `X` + full-width digits;
  - 1,000 spaced `XXXX` groups + Arabic-Indic digits;
  - 4,000 `*` + digits only, which must give null.

  Each case also asserts the type-only result.

## Evidence
- **Fails before the fix:** with the old regex, the new test failed because the child was killed at the deadline.
- **Passes after the fix:** the new test passes.
- **Timings** (ad-hoc run of the fixed code through `node --import tsx`, scratchpad script):

  | Input | Time |
  |---|---|
  | 48 X's | 2.8 ms (first call, includes JIT warm-up) |
  | 1,000-character variants | 0.08–0.10 ms |
  | 10,000-character variants | 0.05–0.33 ms |
  | 100,000-character variants | 0.17–2.8 ms |

  Every input gave `VISA`. The time grows roughly linearly, with no blow-up.
- **Suite:** `npm test` → `Test Files 11 passed (11)`, `Tests 294 passed (294)`.
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → `smoke-dist: OK (... dist gemini, app, upload)`.
- **Lint:** `npm --prefix client run lint` → exit 0.
- **Whitespace:** `git diff --check` → clean.
- **Mutation checks on the new sanitizer.** All were killed; the file was restored byte for byte afterwards.

  | Mutant | Result |
  |---|---|
  | no digit removal | 14 failed |
  | ASCII `\d` only (undoes S2) | 6 failed |
  | no held-digit condition | 2 failed |
  | no two-mask condition | 4 failed |
  | dash not treated as a mask | 3 failed |
  | drop every word | 14 failed |

- **S1 and S3 untouched:** this round didn't change `SUMMARY_LINES` or `AFTER_SUBTOTAL`, and their tests still pass.
- No Gemini calls.

## Files changed
- `server/src/lib/gemini.ts` (`stripCardDigits` only)
- `server/test/payment-perf.test.ts` (new)
- `NOTES.md` (Bugs fixed: S4)
- `review/task-05-codex-2.md` (Codex's review, uncommitted until now)
- this response
