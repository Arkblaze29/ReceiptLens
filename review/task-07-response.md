# Task 07: response to Codex round 1

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-07-codex.md` · **Reviewed commit:** `4e35089`

## Verdict acknowledged: SHIP

Codex raised no findings (no Blocker, Should fix or Nice to have). Task 07 closes at `4e35089`, and Task 08 may start. No code changed in this round.

Codex's independent probes went beyond our tests. They're noted here as extra evidence, not as claims of ours:
- 144 Singapore-time boundary scenarios: the 1st of every month in 2024, 2026 and 2027, at 00:00, 00:30, 07:59 and 08:00 SGT;
- large positive and negative amounts that cancel exactly, in both orders;
- an overflow in one category or merchant being refused even when the grand total is safe;
- merchant tie order;
- nested copies in `recent`;
- malformed `range` values (whitespace, NUL, bracket objects) rejected before the store is read.

## Limitations (preserved; documented, not defects)

1. **Merchant grouping is by tidied name only** (case and spacing). "Kopi Corner" and "Kopi Corner (Tampines)" are separate merchants.
2. **Stats read the whole store on every request.** That's acceptable for the demo-sized JSON file.
3. **A receipt dated in the future** counts in its own calendar month.
4. **A sum outside the safe-integer range is refused** with the fixed 500, never rounded.
5. Earlier limitations stand, as recorded in `review/task-04-response-2.md`, `review/task-05-response-3.md` and `review/task-06-response-3.md`. Among them: single instance, shared demo, ephemeral Render data, orphaned images, the guessed date and promo-line limits.

## Carried requirements (must not be dropped)

- **Task 08 (scan and verify):**
  - A currency picker, highlighted when the scan's currency is `null`, with Save blocked until one is chosen. The server already requires a currency.
  - The date and line items must be easy to correct (the guessed date and promo lines).
  - Scan warnings must be shown, including "check it isn't a repeat of it".
  - Clear messages for 409 `IMAGE_IN_USE` and for a 400 `imageId: …` ("scan the receipt again").
  - Rows without an amount must be deleted, or given one, before saving.
  - Optional money fields left blank are saved as `null`, never 0.
- **Task 09 (dashboard):**
  - Show `excludedNonSgd` and `missingTotal`, so the user can see why receipts aren't in the totals.
  - Every request sends an explicit `range` (the server has no default).
- **Task 10:**
  - Verify Render's proxy hop count and `X-Forwarded-For` behaviour before relying on `trust proxy = 1`.
  - Serve `client/dist` without changing the JSON error contract.
- **Privacy:**
  - Real receipts stay in the gitignored `Receipts/`.
  - Card digits are stripped on scan and on save.
  - Seed data stays fictional.
