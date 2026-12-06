# Task 11: third set of post-SHIP changes, for Codex round 6

**Why there's a round 6:** Codex said SHIP in round 5, at `922a284`, and Shang closed the task in `fa68996`. Shang then ran a third Claude Code `/code-review`. It raised two findings, and Shang asked for both to be fixed. They change code after the SHIP, so Codex needs to re-review them. Codex's file is `review/task-11-codex-6.md`, and I'll answer it in `task-11-response-6.md`.

**Base:** `fa68996`. **Increment:** the commit after it (see the commit commands given to Shang).

## The two findings and what changed

| # | Finding | Change |
|---|---|---|
| 1 (nit, from round 5's change) | When a scan result leaves focus where the user moved it, nothing tells a screen-reader user the result is ready. The "Reading receipt…" status unmounts, and the verify screen's status regions mount with their content already in place | `client/src/App.tsx`: a persistent screen-reader-only live region, `<p className="sr-only" role="status">{announcement}</p>`, after `DemoNotice`. See below. |
| 2 (pre-existing, older than Task 11) | "Save without the photo" removes itself once `imageId` is cleared, so keyboard focus fell to `<body>` | `client/src/components/ReceiptForm.tsx`: its click handler calls `set('imageId', null)`, then `submitButton.current?.focus()`. Save is already enabled after the failed save, so focus lands on it before the clicked button unmounts. |

**How the live region in #1 works:**
- `mainRef` and a helper `focusMovedAway()` moved above `scan`. The helper is true when `document.activeElement` is something other than `null`, `<body>` or `<main>`, which is the same rule the focus effect used before.
- `showScanResult(next, said)` sets `announcement` to `said` only when `focusMovedAway()` is true, and to `''` otherwise, so a heading that does get focus isn't announced twice.
- Each new scan clears the announcement.
- The focus effect now calls the same helper: `if (scanResultView.current === view && focusMovedAway()) return`.
- The texts are "Receipt read. Check what was read." and "Scanning failed. " followed by the existing error message.

**Tests:**
- `client/test/App.test.tsx`:
  - "leaves focus on a control the user moved to while the scan was reading" now also requires the announcement text, in an element with `role="status"`;
  - new: "keeps focus in the form after 'Save without the photo'" (scan → save → 409 `IMAGE_IN_USE` → press the button → the button is gone and focus is on Save).
- **Side effect:** the new region is always in the page, so three existing `getByRole('status')` queries became ambiguous: `App.test.tsx:85` (Reading receipt) and `Receipts.test.tsx:260,303` (Demo data restored). They now find the element by its text and assert `role="status"`. What they check is unchanged.

**Docs:**
- The client test count in `README.md` and `docs/devpost.md` is now 41 (596 in total, so "over 580" holds).
- `NOTES.md` has two 7 Dec entries under "Bugs fixed".

## Verification (run by me on the working tree)

| Check | Result |
|---|---|
| Red first | both new assertions failed: the announcement text wasn't found, and focus was on `<body>` instead of Save |
| `npm test` | server 23 files / **555**; client 3 files / **41**; all pass |
| Client stability | three full client runs, 41/41 each |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| `git diff --check` | clean |

**Not run:**
- a real browser or screen reader, so whether a given screen reader speaks the live-region update is unverified;
- Gemini or the live site.

## Known gaps / risks

- **The announcement text stays in the hidden region** until the next scan. Unchanged text doesn't re-announce, and a new scan clears it first, so a repeat of the same message is announced again.
- **Only scan results are announced this way.** Save, edit and delete results unmount their form or button, so focus moves normally.
- **"Save without the photo"** focuses Save synchronously, before React re-renders. If Save were disabled at that moment, `focus()` would do nothing. After a failed save it's enabled, unless the user has made the draft invalid in the meantime.
- **B1 is unchanged:** video, public repository, signed-out checks and the deployed version are **Needs Shang**. The submission is not complete.

## Review focus

1. **Is the announcement set only when focus is skipped?** Is it cleared at the right times? Can it double-announce with a focused heading?
2. **Does hoisting `mainRef` and `focusMovedAway` change the focus effect's behaviour** in any of round 5's nine cases?
3. **Is the "Save without the photo" focus move safe** when the draft has since become invalid, so Save is disabled?
4. **Do the three rewritten status queries still check the same thing?**

## Files to review

- `client/src/App.tsx`, `client/src/components/ReceiptForm.tsx`
- `client/test/App.test.tsx`, `client/test/Receipts.test.tsx`
- `README.md`, `docs/devpost.md`, `NOTES.md`
