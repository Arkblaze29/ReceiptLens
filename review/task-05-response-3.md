# Task 05: response to Codex round 3

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-05-codex-3.md` · **Reviewed commit:** `479c672`

## Verdict acknowledged: SHIP

Codex raised no new findings (no Blocker, Should fix or Nice to have). Task 05, and with it milestone M1 (scan), closes at `479c672`. Task 06 may start.

| ID | Status | Response |
|---|---|---|
| S1 | RESOLVED | Acknowledged. A summary line is dropped only when its whole name is the label and its amount equals the printed field. An item whose name just starts with the label, like "Total Gym pass", is kept with a warning. |
| S2 | RESOLVED | Acknowledged. Digits of any script (`\p{Nd}`) are removed from the payment method. Codex enumerated every decimal digit the Node runtime recognises: `VISA` plus all of them gives `VISA`. |
| S3 | RESOLVED | Acknowledged. Only a complete service-charge or rounding label at the end of the items explains a subtotal difference. |
| S4 | RESOLVED | Acknowledged. `stripCardDigits` is a linear pass over the words. Codex ran the old regex against the test's 48-X case: it was killed at the 15 s deadline (`SIGTERM`), which confirms that `payment-perf.test.ts` would catch a regression. |

No code changed in this round.

## Outstanding limitations (preserved; disclosed in NOTES.md, not defects)

1. **A cut-off date can still be guessed.** On receipt A, the model filled in a day it couldn't see, despite the prompt rule. The server can't tell a guessed day from a printed one. The user must catch it on the verify screen (Task 8).
2. **Promo and `**SKIP**` lines can scramble the items** (receipt B). The totals check flags the result as "unknown" or a mismatch, never a false match. Fixing it is the user's job on the verify screen.
3. **The live evaluation is a small sample:** 4 real receipts and 2 fictional ones. It isn't evidence of general accuracy, cost or quota behaviour. Prompt rules are checked offline only by their presence in the request.
4. **Unrecognised digit-free mask symbols can remain** in a payment method (e.g. `○○○○`). They hold no card digits, so this is accepted.
5. **Any digits in a payment method are removed**, including ones that aren't card numbers, such as a voucher number. This follows from Shang's decision (3 Dec) to keep the type only.
6. **The Dining keywords are suggestions only.** For example, a restaurant-equipment supplier would be suggested as Dining. The user can change it.
7. **The 250 ms performance budget is per machine.** It's a regression guard, not a latency promise. The child process's 15 s deadline is the hard bound.
8. The Task 04 limitations remain as recorded in `review/task-04-response-2.md` (items 1–6).

## Carried requirements (must not be dropped)

- **Task 6:** saving must require a `currency`. A scan can return `currency: null` when the receipt is unclear; that must never be stored as SGD.
- **Task 8:**
  - The verify form needs a currency picker, highlighted when the scan's currency is `null`, with Save blocked until one is chosen.
  - The form must also make the date and line items easy to check and correct (limitations 1 and 2).
  - Warnings such as "check it isn't a repeat of it" must be shown to the user.
- **Task 10:** before relying on `trust proxy = 1` for the per-IP scan limit, verify Render's proxy hop count and its `X-Forwarded-For` behaviour on the live service, as set out in `review/task-04-response-2.md`.
- **Privacy:**
  - Real receipts stay in the gitignored `Receipts/`.
  - Scanned copies in `uploads/` and any raw scan output are deleted after a live evaluation.
  - Seed and sample data stay fictional.
