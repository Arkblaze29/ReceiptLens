# Task 11: second set of post-SHIP changes, for Codex round 5

**Why there's a round 5:** Codex said SHIP in round 4, at `3b8b208`, and Shang closed the task in `f65a0bd`. Shang then ran a second Claude Code `/code-review` on the Task 11 branch. It raised five minor ("nit") findings, and Shang asked for all five to be fixed. They change code after the SHIP, so the review protocol needs Codex to re-review them. Codex's file is `review/task-11-codex-5.md`, and I'll answer it in `task-11-response-5.md`.

**Base:** `f65a0bd`. **Increment:** the commit after it (see the commit commands given to Shang).

## The five findings and what changed

| # | Finding | Change |
|---|---|---|
| 1 | `csv.ts` held the UTF-8 BOM as a raw, invisible U+FEFF character, and its test checked for it with the same raw character. If a tool stripped it, the export would lose the BOM and `startsWith("")` would still pass. `FORMULA_START` also held raw look-alike characters, and `−` (U+2212) is hard to tell from `-` | `server/src/lib/csv.ts`: the BOM is written `\uFEFF`, and the regex is `/^[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20\uFE62\uFE63\uFE66\u2212]/`. `server/test/csv.test.ts:17,77` use `\uFEFF`. Neither file has a raw U+FEFF now (byte check: 0). The characters matched are unchanged. The helper test cases still hold the visible full-width and small-form characters as data. |
| 2 | README and Devpost still said Task 11 was "in review" after its SHIP | `README.md:136` and `docs/devpost.md:43,70` now say every task, 00–11, ended in SHIP, and that "all but one" went back for fixes. The finding's suggested wording ("all went back for fixes") would have been wrong: `git log` shows Task 07 closed in round 1 (`close task 07 with Codex round 1 SHIP`). This wording is about the review only; B1, the submission steps, is separate. |
| 3 | NOTES.md "Bugs fixed" was missing the focus bugs fixed in `bcbba7d` and `3b8b208` (root CLAUDE.md: "Keep NOTES.md … up to date with decisions and bugs fixed") | `NOTES.md` has three 6 Dec entries at the end of "Bugs fixed": focus lost after a failed save, the N2 follow-up (a field the user had moved to), and change #5 below. |
| 4 | The failed-save focus test relied on jsdom taking focus off the disabled Save button. In round 4, Codex found that removing the lost-focus branch passed the test when run alone | `client/test/App.test.tsx`: after clicking Save, the test calls `save.blur()` and asserts focus is on `<body>`, then releases the 500 and requires focus back on Save. |
| 5 | A finished scan moved focus to the new screen even if the user had moved focus elsewhere while it was reading (N2's pattern at App level) | `client/src/App.tsx`: the scan's success and failure callbacks call `showScanResult(next)`, which records `scanResultView.current = next` before `setView`. In the focus effect, when the view is that scan-result view, focus moves only if `document.activeElement` is `null`, `<body>` or `<main>`. Otherwise the user's focus stays put. Views the user asked for, and save, edit and delete results, are unchanged. New test: "leaves focus on a control the user moved to while the scan was reading" (focus the Dashboard tab during the scan, then release it: the check screen shows and the tab keeps focus). |

**Docs:** the test counts in `README.md` and `docs/devpost.md` are now 555 server and 40 client. "Over 580" still holds (595 in total).

## Verification (run by me on the working tree)

| Check | Result |
|---|---|
| #5 red first | the new scan-focus test failed: focus on "Check what was read" instead of the Dashboard tab |
| #4 mutant, **test run alone** | effect reduced to `active === submitButton.current`: `vitest -t "save fails"` **fails** (it passed before this change); restored, it passes |
| #1 BOM mutant | `\uFEFF` removed from csv.ts: `csv.test.ts` fails 1; restored, 41/41 |
| `npm test` | server 23 files / **555**; client 3 files / **40**; all pass |
| Client stability | `npm --prefix client test -- --run` three times: 40/40 each |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| `git diff --check` | clean |

**Not run:**
- a real browser or a screen reader;
- opening the CSV in a spreadsheet;
- Gemini or the live site.

## Known gaps / risks

- **#5 identifies a scan result by object identity.** `scanResultView` keeps the last scan-result view. A later view the user asks for is a different object, so it is never mistaken for one. If a failed scan's "Try again" leads to another result, `showScanResult` records the new object.
- **#5 only covers scan results.** The save, edit and delete results also arrive asynchronously, but their form or button is unmounted or disabled when the view changes, so focus is already on `<body>`. They were left unchanged on purpose.
- **B1 is unchanged:** video, public repository, signed-out checks and the deployed version are **Needs Shang**. The submission is not complete.

## Review focus

1. **#5:**
   - Can the `scanResultView` check skip a focus move it shouldn't? For example: scan → failed → Try again → verify, or a scan result after the user pressed a tab (that result is invalidated, so no `setView`).
   - Is "null, body or main" the right set?
   - Does the effect still focus the "Try again" control after a failed scan when focus is on `<main>`?
2. **#4:** does the explicit `blur()` still model the real case, and does it now pin the lost-focus branch when the test runs alone?
3. **#1:** do the escaped regex and BOM match exactly the same characters as before? Check the compiled output too.
4. **#2 and #3:** is the "all but one" wording accurate against the `review/` history, and are the NOTES entries accurate?

## Files to review

- `client/src/App.tsx`, `client/test/App.test.tsx`
- `server/src/lib/csv.ts`, `server/test/csv.test.ts`
- `README.md`, `docs/devpost.md`, `NOTES.md`
