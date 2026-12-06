# Task 11: post-SHIP changes for Codex round 3

**Why there's a round 3:** Codex said SHIP in round 2, at `20dc05b`, and Shang closed the task in `932b52f`. Afterwards Shang ran a Claude Code `/code-review` on the Task 11 branch. It raised six minor ("nit") findings, and Shang asked for all six to be fixed. Because these changes land after the SHIP, the review protocol needs Codex to re-review them before Task 11 closes again. Codex's round-3 file is `review/task-11-codex-3.md`, and I'll answer it in `task-11-response-3.md`.

**Base:** `932b52f`. **Increment:** the commit after it (see the commit commands given to Shang).

## The six findings and what changed

| # | Finding | Change |
|---|---|---|
| 1 | "Download CSV" is a plain `<a download>`: if the server fails, the user gets a failed or junk download with no message in the app | **Documented, not rebuilt.** README "Limitations" gains a bullet: errors appear only in the browser's download bar, and some browsers save the error text as the .csv. The behaviour is unchanged; fetching the file as a Blob with an in-app alert was judged too much for submission day. |
| 2 | The failed-save focus test only asserted "not the heading" | `client/test/App.test.tsx` now asserts `document.activeElement` is the Save button. **This exposed a real bug** (below). |
| 3 | "Receipt saved" was `role="status"` *and* had its heading focused, so it could be announced twice | `client/src/App.tsx`: `role="status"` removed from the saved section, with a comment saying why. |
| 4 | The CSV formula guard skipped the small-form `﹦ ﹢ ﹣` (U+FE66, U+FE62, U+FE63) and the minus sign `−` (U+2212) | `server/src/lib/csv.ts`: added to `FORMULA_START`, with a comment saying it's a precaution and that spreadsheet behaviour is unverified. `server/test/csv.test.ts`: 4 helper cases. `NOTES.md`: the CSV entry is extended. |
| 5 | A failed scan focused `<main>`, not "Try again" | `client/src/App.tsx`: the "Try again" button carries `data-focus-on-view`. The effect picks the `h1` first, then that control, then `<main>`. It sets `tabIndex = -1` only on a heading or `<main>`, so the button keeps its normal tab order. New test: "moves focus to 'Try again' when a scan fails". |
| 6 | The demo script's cue said "Harbourline Provisions", but the app shows "HARBOURLINE PROVISIONS (DEMO)" | `docs/demo-script.md`: the cue matches what is read. |

**The real bug from #2:** with the stronger assertion, the failed-save test failed on every full run (5/5). After a failed save, `document.activeElement` was `<body>`. The Save button is `disabled` while saving, and jsdom 31, like browsers, takes focus off a control when it becomes disabled.

Run on its own, the same test once passed. I didn't find out why. It now passes reliably in the full suite, after the fix below.

**Fix:** `client/src/components/ReceiptForm.tsx` has a ref on the submit button. An effect returns focus to it once `saveError` is set and `saving` is false. The error itself is still announced by its existing `role="alert"`.

**Docs:** the test counts in `README.md` and `docs/devpost.md` are now 555 server and 38 client. "Over 580" still holds (593 in total).

## Verification (run by me on the working tree, 6 Dec)

| Check | Result |
|---|---|
| New tests red first | "Try again" focus test failed (focus on `<main>`). The failed-save test failed 5/5 full runs (focus on `<body>`). The 4 new CSV helper cases failed. |
| `npm test` | server 23 files / **555**; client 3 files / **38**; all pass |
| Client stability | `npm --prefix client test -- --run` five times in a row: 38/38 each time |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | client built; server `tsc` OK; `smoke-dist: OK` |
| `git diff --check` | clean |

**Not run:**
- a real browser or a screen reader for the focus changes (jsdom only this time);
- opening the CSV in a spreadsheet;
- Gemini or the live site.

## Known gaps / risks

- **Focus in a real browser:** browsers handle focus on a disabled button slightly differently. The fix doesn't rely on that: it re-focuses only after the button is enabled again. It is still only checked in jsdom.
- **`data-focus-on-view`** is used by one control. If another view ever marks a control *and* has an `h1`, the heading wins. That's intended, but nothing enforces it.
- **B1 is unchanged:** video, public repository, signed-out checks and the deployed version are still **Needs Shang**. The submission is not complete.

## Review focus

1. **Save-focus fix:** can the `ReceiptForm` effect fire when it shouldn't? For example:
   - after a later successful save;
   - when the form unmounts on success;
   - with an `IMAGE_IN_USE` error where "Save without the photo" might be a better target;
   - while `check.input` is null, so the button stays disabled and `focus()` does nothing.
2. **App focus effect:**
   - Is the h1 → `[data-focus-on-view]` → `<main>` order right for every view?
   - Is skipping `tabIndex = -1` for the control correct?
   - Does dropping `role="status"` from the saved view lose an announcement anywhere focus does *not* move there?
3. **CSV guard:** are the four added characters harmless to ordinary data? For example, a note starting with "−" now gets an apostrophe.
4. **Docs:** are the new README limitation and the demo cue accurate?

## Files to review

- `client/src/App.tsx`, `client/src/components/ReceiptForm.tsx`, `client/test/App.test.tsx`
- `server/src/lib/csv.ts`, `server/test/csv.test.ts`
- `README.md`, `docs/devpost.md`, `docs/demo-script.md`, `NOTES.md`
