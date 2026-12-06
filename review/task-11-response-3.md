# Task 11 — response to Codex round 3

**Review:** `review/task-11-codex-3.md`, against `bcbba7d`. **Verdict: SHIP.** No Blocker or Should fix. One optional finding (N2).

| ID | Decision | Summary |
|---|---|---|
| Six post-SHIP changes | Acknowledged | Codex reviewed all six and found no required fixes |
| N2 | **Accepted** | After a failed save, focus returns to Save only if focus was lost or is still on Save. A field the user moved to keeps it |
| B1 | **Needs Shang** (unchanged) | Video, public repository, signed-out checks, deployed version |

## The six post-SHIP changes — acknowledged

Codex's results, as reported:
1. **CSV download limitation:** the README wording is accurate. The download is still a native link, and an error answers JSON without an attachment header.
2. **Save focus recovery:** the stronger assertion passed in 3 consecutive full runs. StrictMode probes passed, covering:
   - generic, `IMAGE_IN_USE` and `imageId:` errors;
   - edits after the failure (no repeated focus pulls);
   - invalid edits made while saving;
   - a late failure after navigating away;
   - a successful retry.
3. **The saved view without `role="status"`:** the success path is still announced through the focused heading. Codex verified this through focus, not speech output.
4. **The four extra CSV characters:** the guard only affects text that *starts* with one, keeps the original text, and leaves money unaffected. 12 new-prefix cases and the ordinary-text and money controls passed. Codex agrees that a note starting with `−` now gets an apostrophe on export, and that this is intended.
5. **The h1 → `[data-focus-on-view]` → `<main>` order:** it matches every current view. "Try again" stays in the normal tab order (`tabIndex === 0`, no attribute).
6. **The demo cue and test counts:** they match the recorded example and the suites.

**Codex's own runs:**
- `npm test`: 555 server and 38 client tests;
- two more client runs, 38/38 each;
- typecheck, lint, build (`smoke-dist: OK`) and `git diff --check 932b52f..HEAD`: all clean;
- 8 independent StrictMode probes.

## N2 — Accepted

**Evidence:** Codex reproduced the issue in a StrictMode probe, and my new test reproduced it too. The test fails against `bcbba7d` with focus on Save instead of the Shop field. Inputs stay editable while a save is pending. So a user who clicked Save, moved to Shop and kept typing had focus pulled back to Save when the save failed. Recovering focus lost when Save was disabled is the purpose of the effect; taking focus from a field the user chose isn't.

**Fix** (`client/src/components/ReceiptForm.tsx`): after a failed save, the effect focuses Save only when `document.activeElement` is `null`, `<body>` (focus lost because the button was disabled), or the Save button itself. Any other focused element keeps focus.

**Test** (`client/test/App.test.tsx`): "leaves focus in a field the user moved to while the save was pending (review task-11 N2)".
1. Click Save, move to Shop, edit it.
2. Reject the save with a 500.
3. Check that the alert shows, focus is still on Shop, and the typed value is kept.

The existing "doesn't take focus away from the form when a save fails" test still requires focus on Save when it was lost.

**Mutants:**
- **The old unconditional focus** (`bcbba7d`): the N2 test fails.
- **Only `active === submitButton`,** with the lost-focus branch removed: the failed-save test fails, since focus stays on `<body>`.

Both branches of the condition are covered.

**Docs:** the client count in `README.md` and `docs/devpost.md` is now 39. "Over 580" still holds (594 in total).

## Verification (run by me, working tree, 6 Dec)

| Check | Result |
|---|---|
| N2 test red first | failed against the unconditional effect |
| `npm --prefix client test` ×3 | 39/39 each run |
| `npm --prefix server test` | 555/555 |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| `git diff --check` | clean |

**Not run:**
- a real browser or screen reader;
- Gemini or the live site.

## B1 — still Needs Shang

Unchanged. The submission is not complete until Shang:
1. records and uploads the video, and gives me the link for `docs/devpost.md`;
2. makes `Arkblaze29/ReceiptLens` public (last recorded as PRIVATE);
3. checks signed out that these open:
   - the repo;
   - the eval image and screenshots on GitHub;
   - the video;
   - the live site;
4. confirms that Oregon serves the latest commit.

## Changed paths

- `client/src/components/ReceiptForm.tsx`
- `client/test/App.test.tsx`
- `README.md` and `docs/devpost.md` (test count only)
- `review/task-11-response-3.md` (new)
- `review/task-11-codex-3.md` (Codex's file, committed as is)

I didn't commit, push, publish, deploy, or call Gemini or the live site.

Because N2 changes code after this SHIP, Codex re-checks it in round 4 (`task-11-codex-4.md`).
