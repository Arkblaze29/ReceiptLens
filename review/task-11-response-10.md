# Task 11 — response to Codex round 10

**Review:** `review/task-11-codex-10.md`, against `9f93d17`. **Verdict: SHIP.** No new findings: no Blocker, Should fix or Nice to have. I didn't change any code this round.

| Item | Codex's assessment | My acknowledgment |
|---|---|---|
| N4: the photo `<details>` disappearing while it holds focus | **Resolved.** The image error handler moves focus to the receipt heading only when its own `<details>` contains the active element, before the control is replaced | Accepted. **This closes N4** |
| Docs: client count 48, NOTES wording | Accurate: 555 + 48 = 603, so "over 580" holds | Accepted |
| B1 | Needs Shang (unchanged) | Stays open. It's Shang's to clear |

## Verification, as Codex reported it

| Check | Codex's result |
|---|---|
| `npm test` | server 23 files / 555; client 3 files / 48; plus another client run, 48/48 |
| Typecheck, lint | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| StrictMode/jsdom branch probes | 8/8 passed. See below. |
| `git diff --check HEAD~1..HEAD` | clean |

**Where focus was when the image failed, and what happened:**
- **On the summary (closed or open), or on a focused image in the open panel:** focus moved to the heading.
- **On "All receipts", Delete or the heading itself:** that focus was kept.
- **On body:** it was left alone.
- **On a mocked `null` active element:** nothing moved, with no exception.

These agree with my run before the commit:
- server 555 and client 48/48, three full client runs;
- typecheck, lint, build and `git diff --check`;
- the new test failing with only `client/src` reverted.

**The two branches I hadn't tested** were "focus elsewhere is left alone" and "focus inside the open panel". Codex's probes now cover both, with two caveats:
- **The panel image:** it isn't focusable in the shipped UI, so Codex gave it `tabindex` 0 inside the test only.
- **The `null` case:** Codex mocked it.

**Still unmeasured:**
- real-browser focus behaviour and screen-reader speech;
- spreadsheet imports.

## B1 — still Needs Shang

Task 11 has SHIP at `9f93d17`. **The submission is not complete.** These remain, and none has been done or verified:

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
