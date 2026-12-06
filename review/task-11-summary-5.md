# Task 11: fourth set of post-SHIP changes, for Codex round 7

**Why there's a round 7:** Codex said SHIP in round 6, at `2a67792`. Shang then ran a fourth Claude Code `/code-review` on the whole Task 11 branch. It raised four findings, and Shang asked for them to be applied. Three change app code after the SHIP, so Codex needs to re-review them. Codex's file is `review/task-11-codex-7.md`, and I'll answer it in `task-11-response-7.md`.

**Base:** `baaf010` (the round-6 closing commit). **Increment:** the commit after it.

## The four findings and what was done

| # | Finding | Outcome and change |
|---|---|---|
| 1 | N3 from round 6: "Save without the photo" on an invalid draft focuses the disabled Save, so focus falls to `<body>` | **Fixed**, which supersedes the Deferred verdict in `task-11-response-6.md`. `client/src/components/ReceiptForm.tsx`: the click handler focuses Save when `check.input` is valid. Otherwise it focuses the form's first `[aria-describedby]` element. A `Field` sets that attribute only when it has an error message. When there's none (only an `errors.items` message, which has no input), it focuses the form's first `input`. Removing the photo doesn't change `check.input`, so testing it before the state update is safe. |
| 2 | A failed scan with focus moved away could be announced twice: the live region said "Scanning failed. <message>" and the failed view's `role="alert"` held the same message | **Fixed.** `client/src/App.tsx`: the live region now says only "Scanning failed.", and the alert reads out the reason. |
| 3 | A failed CSV export downloads the error JSON as the file | **No change.** `README.md:148` already lists this as a known limit ("CSV download errors aren't shown in the app"), which is the finding's own "accept as a demo limitation" option. Fetching the file as a blob would add state and a new error path to `ReceiptList` for a demo-only failure. |
| 4 | The announcement stayed in the hidden region on later screens | **Fixed.** `client/src/App.tsx`: `go()` and the successful-save path clear it. `updated` and `deleted` start from the detail view, which is reached only through `go()`, so the announcement is already clear there. |

**Tests, in `client/test/App.test.tsx`:**
- the moved-focus scan test now also goes home and requires the announcement to be gone;
- new: "says only 'Scanning failed.' …": focus a tab, the scan returns 422, the status says exactly that, and the alert holds the message;
- new: "moves focus to the marked field after 'Save without the photo' when the draft is invalid (review task-11 N3)": after the 409, the item amount is set to `not money`, Save is disabled, the button is pressed, and focus ends on that Amount input.

**Docs:**
- the client test count is now 43 in `README.md` and `docs/devpost.md` (598 in total, so "over 580" holds);
- the two 7 Dec entries in `NOTES.md` were amended to match.

## Verification (run by me on the working tree)

| Check | Result |
|---|---|
| Red first | with only `client/src` stashed, the three changed or new tests failed (3 failed, 13 passed); restored, 16/16 |
| `npm test` | server 23 files / **555**; client 3 files / **43**; all pass |
| Client stability | two more full client runs, 43/43 each |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | client `tsc -b` and Vite, then `smoke-dist: OK` |
| `git diff --check` | clean |

**Not run:**
- a real browser or screen reader;
- Gemini or the live site.

## Known gaps / risks

- **The fallback focus target** for #1 is the first field with an error in DOM order, which may not be the field the user just broke.
- **An invalid draft with only an items-level error** gets focus on the first input (Shop). There's no regression test for that branch: it's checked by reading the code only.
- **#3 is still a documented limitation**, not a fix.
- **B1 is unchanged:** video, public repository, signed-out checks and the deployed version are **Needs Shang**. The submission is not complete.

## Review focus

1. **#1:** is testing `check.input` before `set('imageId', null)` takes effect correct? Is `[aria-describedby]` a reliable "has an error" marker in this form? Does the fallback ever focus something unexpected?
2. **#2 and #4:** is the announcement still set only when focus is skipped, and cleared on every path away from a scan result: `go`, a save, a new scan?
3. **#3:** is leaving it as a documented limitation acceptable?

## Files to review

- `client/src/App.tsx`, `client/src/components/ReceiptForm.tsx`, `client/test/App.test.tsx`
- `README.md`, `docs/devpost.md`, `NOTES.md`
