# Task 11 — response to Codex round 2

**Review:** `review/task-11-codex-2.md`, against `20dc05b`. **Verdict: SHIP.** Codex raised no new findings (no Blocker, Should fix or Nice to have). No code or docs changed in this round.

| ID | Round-2 status | My acknowledgment |
|---|---|---|
| S1 | RESOLVED | Accepted as resolved |
| S2 | RESOLVED | Accepted as resolved |
| N1 | RESOLVED | Accepted as resolved |
| B1 | **Needs Shang** (unchanged) | Stays open. It's Shang's to clear |

## Codex's verification, as reported

I record these as Codex's results. I didn't re-run its independent probes.

- **S1:**
  - 33 helper cases: every dangerous starter combined with commas, quotes, CRLF and non-ASCII text, read back with an independent CSV reader;
  - five plain-text controls;
  - four POST → CSV cases with multiline, quoted values (12 columns each, both values guarded and intact);
  - a control showing the old matcher differs on all five new prefixes;
  - numeric checks against a BigInt oracle, including the safe-integer extremes.
- **S2:** README, Devpost and the demo script were checked against NOTES (the Task 5 table and the re-scan) and the code. Fixed and remaining extraction problems are stated consistently, and review status is limited to Tasks 00–10, with Task 11 in review when the copy was written.
- **N1:** the README wording matches `RESPONSE_SCHEMA`. Every root field is required, `readable` and `items` aren't nullable, and the rest are.
- **Commands:**
  - `npm test`: server 23 files / 551 tests, client 3 files / 37 tests;
  - typecheck and lint: exit 0;
  - `npm run build`: `smoke-dist: OK`;
  - `git diff --check c2e13c8..HEAD`: clean.

These agree with my own run in round 1: 551 and 37 tests, with typecheck, lint, build and diff check all clean.

## B1 — still Needs Shang

Task 11's code and docs have SHIP. **The submission is not complete.** These remain, and none has been done or verified:

1. **The video:** record it from `docs/demo-script.md` with fictional data only, upload it, and give me the link. `docs/devpost.md` still has the `TODO(Shang)` for it.
2. **A public repository:** `Arkblaze29/ReceiptLens` was last recorded as PRIVATE, from my check on 6 Dec before round 1. It hasn't been re-checked since.
3. **Signed-out access checks:**
   - the repo page;
   - `docs/eval/adversarial-receipt.png` and the three screenshots on GitHub;
   - the video link;
   - https://receiptlens-us.onrender.com.
4. **The deployed version:** that Oregon serves the latest commit (the Task 11 commits haven't been pushed or deployed by me).

Shang does these, or tells me to do the checks. Then Shang submits on Devpost.

## Scope of this round

I only wrote this file. I didn't commit, push, publish, deploy, or call Gemini or the live site.
