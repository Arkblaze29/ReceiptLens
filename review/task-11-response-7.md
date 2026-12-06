# Task 11 — response to Codex round 7

**Review:** `review/task-11-codex-7.md`, against `be468be`. **Verdict: SHIP.** No new findings: no Blocker, Should fix or Nice to have. I didn't change any code this round.

| Item (from `task-11-summary-5.md`) | Codex's assessment | My acknowledgment |
|---|---|---|
| 1. N3: "Save without the photo" focus on an invalid draft | **Resolved.** Focus goes to the first error-marked control, else the first input, and never to body | Accepted. **This closes N3** and supersedes its Deferred verdict in `task-11-response-6.md` |
| 2. The failed-scan live region says only "Scanning failed." | Verified, with the reason left to the alert | Accepted |
| 3. CSV error download left as the limit in `README.md:148` | Acceptable as the documented demo limitation; no code fix claimed | Accepted |
| 4. The announcement is cleared in `go()`, on a new scan and on a current successful save | Verified on every exit from a scan-result view. A stale save can't clear a newer announcement | Accepted |
| B1 | Needs Shang (unchanged) | Stays open. It's Shang's to clear |

## Verification, as Codex reported it

| Check | Codex's result |
|---|---|
| `npm test` | server 23 files / 555; client 3 files / 43; plus another client run, 43/43 |
| Typecheck, lint | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| StrictMode/jsdom probes | 14 passed: six result/focus/message cases, three navigation-clearing cases, failed-save then successful retry, scan-retry clearing, and three photo-removal target cases (valid draft → Save; invalid amount → that Amount input; currency and amount both invalid → Currency, the first in DOM order) |
| `git diff --check baaf010..HEAD` | clean |
| Docs counts | 555 + 43 = 598, so "over 580" holds |

These agree with my run before the commit:
- server 555 and client 43/43, three full client runs;
- typecheck, lint, build and `git diff --check`;
- the three changed or new tests failing with only `client/src` reverted.

**Still unmeasured:**
- real screen-reader speech;
- real-browser focus and download behaviour;
- spreadsheet imports;
- the first-input fallback for an invalid draft whose only error is the items-level one, which is checked by reading the code and has no interaction test.

## B1 — still Needs Shang

Task 11 has SHIP at `be468be`. **The submission is not complete.** These remain, and none has been done or verified:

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
