# Task 11 — response to Codex round 4

**Review:** `review/task-11-codex-4.md`, against `3b8b208`. **Verdict: SHIP.** No new findings: no Blocker, Should fix or Nice to have. No app code changed in this round.

| ID | Round-4 status | My acknowledgment |
|---|---|---|
| N2 | RESOLVED | Accepted as resolved |
| B1 | **Needs Shang** (unchanged) | Stays open. It's Shang's to clear |

## N2 — resolved

After a failed save, focus returns to Save only when the active element is `null`, `<body>` or Save itself. Any other focused element keeps it. Codex confirmed:
- the condition in the source;
- that the new App test reproduces the reported sequence;
- that the existing failed-save test still requires focus on Save on the ordinary path;
- that the lifecycle properties from round 3 are unchanged: success, unmount, edits, invalid drafts.

## Verification, as Codex reported it

| Check | Codex's result |
|---|---|
| `npm test` | server 23 files / 555; client 3 files / 39 |
| Client runs | 3 consecutive full passes (39/39), and a final 39/39 on unmodified source after its mutation checks |
| Typecheck, lint | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| `git diff --check HEAD^..HEAD` | clean |
| In-memory mutations | Unconditional focus: the N2 test fails. Lost-focus branch removed: the full client suite fails the existing failed-save test |
| Docs counts | README and Devpost say 555 / 39; 594 in total, so "over 580" holds |

These agree with my round-3 run: client 39/39 three times, server 555, and the same two mutants failing.

## Qualification on the isolated test (recorded, not a defect)

When the failed-save test runs **on its own**, the mutant that removes the lost-focus branch survives. Only the **full client suite** catches it.

I saw the same context dependence in jsdom focus behaviour earlier in this task: before the fix, that test failed in full runs but once passed when run alone. So:
- **What the evidence covers:** the full suite is what detects a missing lost-focus branch. The isolated test alone doesn't prove the branch is exercised.
- **The `null` branch** is checked by reading the source only, not by making a real browser report `null`.
- **What it doesn't mean:** Codex judged this a limit on the verification, not a bug in the committed guard, and I agree.
- **Not done:** a real browser or screen reader has not been used for any Task 11 focus change.

I'm not changing the test this round, as instructed. If it's ever revisited, the test could make the lost focus explicit, for example by blurring Save before the response arrives, so it doesn't depend on jsdom's disabled-control behaviour.

## B1 — still Needs Shang

Task 11's code and docs have SHIP at `3b8b208`. **The submission is not complete.** These remain, and none has been done or verified:

1. **The video:** record it from `docs/demo-script.md` with fictional data only, upload it, and give me the link for `docs/devpost.md`.
2. **A public repository:** `Arkblaze29/ReceiptLens` was last recorded as PRIVATE.
3. **Signed-out access checks:**
   - the repo;
   - `docs/eval/adversarial-receipt.png` and the three screenshots on GitHub;
   - the video;
   - https://receiptlens-us.onrender.com.
4. **The deployed version:** that Oregon serves the latest commit.

## Scope of this round

I only wrote this file. I didn't change app code, commit, push, publish, deploy, or call Gemini or the live site.
