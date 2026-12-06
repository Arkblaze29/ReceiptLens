# Task 11: fifth set of post-SHIP changes, for Codex round 8

**Why there's a round 8:** Codex said SHIP in round 7, at `be468be`, and Shang closed the task in `aeececd`. Shang then ran a fifth Claude Code `/code-review` on the whole Task 11 branch. It found nothing new in Task 11's own changes, but it raised three focus bugs that are **older than Task 11**: the same class as "Save without the photo", where pressing a button that then disappears leaves keyboard focus on `<body>`. Shang asked for all three to be fixed. They change app code after the SHIP, so Codex needs to re-review them. Codex's file is `review/task-11-codex-8.md`, and I'll answer it in `task-11-response-8.md`.

**Base:** `aeececd`. **Increment:** the commit after it.

## The three findings and what changed

All three use one of two patterns already reviewed in Task 11:
- **A user-pressed button that unmounts itself:** focus the replacement synchronously in the click handler, before the state update (the pattern of "Save without the photo").
- **A swap that follows a state change, which may be asynchronous:** an effect keyed on the state, skipping the first render through a "last shown" ref. It moves focus **only if it was lost** (`null` or `<body>`), so a control the user moved to keeps it (the N2 rule).

| # | Where | Change |
|---|---|---|
| 1 | `client/src/components/ReceiptDetail.tsx` | Refs on Delete and "Keep it", and an effect on `confirming`. When the confirm opens, focus goes to **"Keep it"**, not "Yes, delete": the finding allowed either, and a second Enter shouldn't delete. When it closes ("Keep it", or a failed delete whose buttons were disabled), focus goes to **Delete**. A successful delete leaves the view, so App's focus effect takes over. |
| 2 | `client/src/components/ReceiptList.tsx` | Refs on "Reset demo data" and Cancel, and an effect on `reset`. When the confirm opens, focus goes to **Cancel**, not "Yes, reset". After cancel, done or a failure, it goes to **"Reset demo data"**. `running` does nothing. The list's "Try again" focuses the `<h1>` (now `tabIndex={-1}` in JSX; App's effect already set that at runtime) before `setLoaded(null)` removes the button. |
| 3 | `client/src/components/ReceiptForm.tsx` | A row's "Remove" focuses the first input of the next `.item` row, else the previous one, else **"Add item"** (new ref), then removes the row. "Remove the N rows with no amount" focuses "Add item" first. |

**Tests:** a new `describe` block in `client/test/Receipts.test.tsx`, "focus stays in place when a pressed button goes", with four tests. Each one focuses the button before clicking, because jsdom doesn't move focus on click.
1. Delete → "Keep it" → Delete; then Delete → "Yes, delete" → a 404 → focus on Delete.
2. Reset → Cancel → "Reset demo data"; then reset → "Yes, reset" → done → focus on "Reset demo data".
3. List 500 → "Try again" → focus on the Receipts heading, then the list loads.
4. Three item rows: remove the first → the next row; remove the last → the previous row; remove the only one → "Add item"; two blank rows → the bulk remove → "Add item".

**Docs:**
- the client test count is now 47 in `README.md` and `docs/devpost.md` (602 in total, so "over 580" holds);
- one new 7 Dec entry in `NOTES.md` "Bugs fixed".

## Verification (run by me on the working tree)

| Check | Result |
|---|---|
| Red first | with only `client/src` stashed, all four new tests failed (4 failed, 19 passed); restored, 23/23 |
| `npm test` | server 23 files / **555**; client 3 files / **47**; all pass |
| Client stability | two more full client runs, 47/47 each |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | client `tsc -b` and Vite, then `smoke-dist: OK` |
| `git diff --check` | clean |

**Not run:**
- a real browser or screen reader;
- Gemini or the live site.

## Known gaps / risks

- **The effects (#1, #2) depend on focus being lost** (`<body>`) when the pressed or disabled button goes. jsdom 31 and current browsers do this, and Task 11's failed-save fix relies on the same behaviour.
- **On a successful reset, focus moves to "Reset demo data"** while "Demo data restored." is announced by its own `role="status"`.
- **#3 finds rows through the DOM** (`closest('.item')`, sibling `.item`), so it depends on the rows staying direct siblings with that class.
- **The Dashboard's retry button** wasn't part of the findings and wasn't checked.
- **B1 is unchanged:** video, public repository, signed-out checks and the deployed version are **Needs Shang**. The submission is not complete.

## Review focus

1. **Is "Keep it" / Cancel the right target when a confirm opens?** The finding suggested "Yes, delete" or "Keep it".
2. **Do the "last shown" refs skip the first render correctly** under StrictMode, and can either effect take focus from a control the user moved to?
3. **#3:** is the sibling-row lookup right for the first, middle and last row, and when the error paragraph, the bulk button or the empty note sits beside the rows?
4. **Does the `tabIndex={-1}` on the Receipts `<h1>` change anything** beyond what App's focus effect already did?

## Files to review

- `client/src/components/ReceiptDetail.tsx`, `client/src/components/ReceiptList.tsx`, `client/src/components/ReceiptForm.tsx`
- `client/test/Receipts.test.tsx`
- `README.md`, `docs/devpost.md`, `NOTES.md`
