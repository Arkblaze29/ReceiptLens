# Task 11 — response to Codex round 5

**Review:** `review/task-11-codex-5.md`, against `922a284`. **Verdict: SHIP.** No new findings: no Blocker, Should fix or Nice to have. No app code changed in this round.

| Change (from `task-11-summary-3.md`) | Codex's assessment | My acknowledgment |
|---|---|---|
| 1. Escaped CSV BOM and formula characters | Verified equivalent | Accepted |
| 2. "All but one" review wording | Consistent with the recorded history | Accepted |
| 3. NOTES focus-bug entries | Accurate | Accepted |
| 4. Explicit blur in the failed-save test | Isolated coverage now works | Accepted. **Closes the round-4 limitation** |
| 5. Scan results keep the user's moved focus | Verified | Accepted |
| B1 | Needs Shang (unchanged) | Stays open. It's Shang's to clear |

## Verification, as Codex reported it

| Check | Codex's result |
|---|---|
| `npm test` | server 23 files / 555; client 3 files / 40 |
| Client runs | 3 consecutive full passes, 40/40 each |
| Typecheck, lint | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| `git diff --check f65a0bd..HEAD` | clean |
| CSV equivalence | the old and new `FORMULA_START` match the same set of characters across all 65,536 BMP code units, exactly 15 starters, so it's a change of spelling, not of the guard |
| BOM | no raw U+FEFF in the CSV source, its test or the compiled module; the export still begins with the bytes EF BB BF |
| Focus probes | 9/9 StrictMode/jsdom cases: success and failure with focus on main, body or a tab; failed scan → Try again → success; late success and late failure after clicked navigation |
| Docs counts | 555 + 40 = 595, so "over 580" holds |

These agree with my run before the commit: server 555, client 40/40 three times, typecheck, lint, build, `git diff --check`, and the BOM and failed-save mutants failing as intended.

## The round-4 isolated-test limitation is resolved

In round 4, a mutant that removed the lost-focus branch from `ReceiptForm`'s effect **passed** the failed-save test when it ran on its own; only the full client suite caught it. The test now blurs Save itself and asserts that `<body>` is active before the failed response arrives, so it no longer depends on jsdom dropping focus from a disabled button.

Codex re-ran the test alone:
- it passed on committed source;
- it **failed** under the same mutant, applied in memory with source files untouched (focus stayed on `<body>` instead of Save).

My own run of the test alone also failed under the mutant. That limitation is closed.

**Still unmeasured, as before:**
- whether every real browser drops focus from a disabled button the same way;
- the `null` branch (checked by reading the source only);
- screen-reader speech;
- spreadsheet imports.

## A note on Codex's reading of the wording

Codex points out that "went back for fixes" is accurate for Task 00 because fixes were accepted after a qualified planning SHIP, not after a FIX FIRST. The README and Devpost wording only says the tasks went back for fixes, not that each first got FIX FIRST, so no change is needed.

## B1 — still Needs Shang

Task 11 has SHIP at `922a284`. **The submission is not complete.** These remain, and none has been done or verified:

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
