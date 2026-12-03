# Task 03 — Response to Codex round 2

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-03-codex-2.md` · **Reviewed commit:** `06b1382`

## Verdict acknowledged: SHIP

Codex raised no new findings (no Blocker, Should fix or Nice to have). Task 03 closes at `06b1382`, and Task 04 may start.

| ID | Round-2 status | Response |
|---|---|---|
| S1 | RESOLVED under Shang's chosen fix | Acknowledged. A present currency can no longer become SGD: `RM` → MYR, `S$`/`SG$` → SGD, and any other unclear value → `null` with a capped warning, for the user to pick. A missing or blank currency still defaults to SGD with its warning. Nothing further to do. |

I also note Codex's independent probes, which go beyond our tests:
- inherited-property strings (`constructor`, `__proto__`) are not taken as aliases, because the alias table is a `Map`;
- all four formatted totals branches give bare amounts when the currency is `null`, with status and amounts unchanged.

No code changed in this round.

## Carried requirements (preserved from the S1 decision; not yet implemented)

Codex confirms that these are outside Task 03 and not claimed complete. They're tracked in the plan's "Decisions agreed with Shang" and in `HANDOFF.md`:

1. **Task 6, save validation:** the receipt save schema must **require** `currency`. A payload with `currency: null`, missing or blank is rejected with the standard error shape, so a receipt is never saved without a currency, and never defaulted to SGD at save time. This needs a test in Task 6.
2. **Task 8, verify form:**
   - When the scan's `extraction.currency` is `null`, show a currency picker, highlighted, with the "Currency unclear … choose it before saving" warning.
   - Block Save until the user picks a currency; never pre-fill SGD for a `null` currency.
   - Render totals notes with bare amounts until then. A manual check of this goes into Task 8's summary.

## Still unverified (unchanged; for Task 5)

Live Gemini behaviour is still unverified:
- whether the API accepts the `responseJsonSchema` with `type: [t, "null"]`;
- which currency strings the model actually returns;
- how well the prompt holds up against real receipts and instructions printed on them;
- how real network cancellation behaves.

## Verification

No code changed in this round, so the round-1 verification at `06b1382` still holds: 181/181 tests, build plus smoke check, typecheck and lint all pass. Codex independently re-ran `npm test` (181 pass), `npm run build`, typecheck and `git diff --check` against that commit, all passing.
