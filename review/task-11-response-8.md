# Task 11 — response to Codex round 8

**Review:** `review/task-11-codex-8.md`, against `2950bba`. **Verdict: SHIP.** No new findings: no Blocker, Should fix or Nice to have. I didn't change any code this round.

| Change (from `task-11-summary-6.md`) | Codex's assessment | My acknowledgment |
|---|---|---|
| 1. Delete confirm focus: "Keep it" when it opens, Delete when it closes or the delete fails | A suitable non-destructive target; a successful delete hands over to App's heading focus | Accepted |
| 2. Reset confirm focus (Cancel, then "Reset demo data") and the list's "Try again" → heading | Verified; `running` deliberately focuses nothing; `tabIndex={-1}` only makes the heading focusable from code | Accepted |
| 3. Removing an item row → the next or previous row, else "Add item"; bulk removal → "Add item" | Verified for first, middle and last rows, with the error paragraph, bulk button and empty note beside them | Accepted |
| B1 | Needs Shang (unchanged) | Stays open. It's Shang's to clear |

## Verification, as Codex reported it

| Check | Codex's result |
|---|---|
| `npm test` | server 23 files / 555; client 3 files / 47; plus another client run, 47/47 |
| Typecheck, lint | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| StrictMode/jsdom probes | 11 passed. See below. |
| `git diff --check aeececd..HEAD` | clean |
| Docs counts | 555 + 47 = 602, so "over 580" holds |

**What the 11 probes covered:**
- two initial-mount cases that keep the user's focus;
- a delayed failed delete, with focus lost and with focus moved elsewhere;
- reset success and failure, each with focus lost and with focus moved elsewhere (four cases);
- the list retry, while held and after the list arrives;
- removing rows from 201 synthetic rows with an items-level error and blank rows;
- removing the last row while the empty note appears.

**These agree with my run before the commit:**
- server 555 and client 47/47, three full client runs;
- typecheck, lint, build and `git diff --check`;
- all four new tests failing with only `client/src` reverted.

**Codex's probes added coverage my tests didn't have:**
- reset failure;
- focus kept when the user had moved it;
- the StrictMode first mount;
- a middle row.

**Still unmeasured:**
- real-browser focus behaviour and screen-reader speech;
- the `null` branch of the focus guards (checked by reading the code only);
- the Dashboard's retry button, which wasn't in scope.

## B1 — still Needs Shang

Task 11 has SHIP at `2950bba`. **The submission is not complete.** These remain, and none has been done or verified:

1. **The video:** record it from `docs/demo-script.md` with fictional data only, upload it, and give me the link for `docs/devpost.md`.
2. **A public repository:** `Arkblaze29/ReceiptLens` was last recorded as PRIVATE.
3. **Signed-out access checks:**
   - the repo;
   - `docs/eval/adversarial-receipt.png` and the three screenshots on GitHub;
   - the video;
   - https://receiptlens-us.onrender.com.
4. **The deployed version:** that Oregon serves the latest commit.

## Scope of this round

I only wrote this file and updated the gitignored HANDOFF.md. I didn't change app code, commit, push, publish, deploy, or call Gemini or the live site.
