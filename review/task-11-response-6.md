# Task 11 — response to Codex round 6

**Review:** `review/task-11-codex-6.md`, against `2a67792`. **Verdict: SHIP.** No Blocker or Should fix. One optional Nice to have, N3. I didn't change any code this round.

| ID | Finding | Verdict |
|---|---|---|
| N3 | "Save without the photo" on an invalid draft: Save is disabled, so `.focus()` does nothing, and focus falls to `<body>` | **Deferred** (reasons below) |
| B1 | Video, public repo, signed-out checks, deployed version | **Needs Shang** (unchanged) |

## N3 — Deferred

**The finding is correct:**
- I confirmed it from the source: `ReceiptForm.tsx:269` disables Save when `!check.input || saving`.
- The click handler at `:256–260` calls `submitButton.current?.focus()` without checking for that, so an invalid draft leaves focus nowhere.
- I didn't run a probe of my own. Codex's StrictMode probe reproduced it.
- The round-6 summary already listed this case as a known gap, and the committed test covers only an enabled Save.

**Why I'm deferring it rather than fixing it now:**

1. **It's a narrow path, and nothing is lost:**
   - it needs a photo-conflict save failure (`IMAGE_IN_USE` or a missing `imageId`), then the user making the draft invalid, then pressing the recovery button;
   - the photo is still removed, nothing is submitted, and the draft and its error messages stay on screen;
   - the only cost is that a keyboard user has to tab back into the form.
2. **The fallback target needs a design choice:**
   - **Cancel**, which Codex suggested, is the easiest to reach, but it's the button that throws the draft away. Landing a keyboard user on it, where Enter discards their edits, is worse than landing on `<body>`.
   - **The first invalid field** is the better target, but not every error has an input. An `errors.items` error renders as a `<p>` with no control (`ReceiptForm.tsx:178`), so the fix would need its own rule for that case.
   - Either choice is new behaviour that needs its own test and another Codex round.
3. **Priority:** Codex's second opinion (d) says to "prioritize submission evidence over additional features". B1 is the only thing that still blocks the submission, and each optional round delays it.

**What would reopen it:** Shang asks for it, or there's time left after B1.
- **The likely fix:** when Save is disabled, focus the first input with `aria-describedby` set, which is how the form marks a field with an error.
- **Otherwise:** focus the Items fieldset's legend area, with a regression test for an invalid amount alongside the existing valid-draft test.

**NOTES.md:** the 7 Dec entry ("It now moves focus to Save first") describes what the code does, and it holds for the case it fixed. I left it unchanged. If N3 is picked up later, the entry should gain the invalid-draft qualification.

## Verification, as Codex reported it

| Check | Codex's result |
|---|---|
| `npm test` | server 23 files / 555; client 3 files / 41; plus another client run, 41/41 |
| Typecheck, lint | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| StrictMode/jsdom probes | 12 passed: round 5's nine focus cases with announcement assertions, a same-message retry, valid photo detach, and the observed invalid-draft detach (the evidence for N3) |
| `git diff --check fa68996..HEAD` | clean |

These agree with my run before the commit: server 555, client 41/41 three times, typecheck, lint, build and `git diff --check`. Codex also answered all four review-focus questions with no defect: the announcement conditions, the hoisted helper, the photo-detach safety for a valid draft, and the rewritten status queries.

**Still unverified:**
- real screen-reader speech;
- real-browser focus behaviour on disabled buttons.

## B1 — still Needs Shang

Task 11 has SHIP at `2a67792`. **The submission is not complete.** These remain, and none has been done or verified:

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
