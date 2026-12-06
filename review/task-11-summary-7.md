# Task 11: sixth set of post-SHIP changes, for Codex round 9

**Why there's a round 9:** Codex said SHIP in round 8, at `2950bba`, and Shang closed the task in `ee2b9c7`. Shang then ran a sixth Claude Code `/code-review`. It raised one finding, older than Task 11: the Dashboard's "Try again" had the same focus loss that round 8 fixed on the receipts list. Round 8's summary had listed it as "not checked". Shang asked for it to be fixed. It changes app code after the SHIP, so Codex needs to re-review it. Codex's file is `review/task-11-codex-9.md`, and I'll answer it in `task-11-response-9.md`.

**Base:** `ee2b9c7`. **Increment:** the commit after it.

## The finding and what changed

| Finding | Change |
|---|---|
| On the Dashboard, "Try again" after a failed load unmounts itself through `setLoaded(null)`, so keyboard focus fell to `<body>` | `client/src/components/Dashboard.tsx`: the `<h1>` has a ref and `tabIndex={-1}`. The click handler focuses it before `setLoaded(null)`. This is the same code as round 8's fix on the receipts list. |

**Test:** the existing `client/test/Dashboard.test.tsx` test, "a failed load says so and can be retried", now focuses "Try again" before clicking it. It then requires focus on the Dashboard heading straight after the click, before the reload. The client test count is unchanged at 47.

**Docs:**
- the 7 Dec NOTES.md entry now says "the Receipts or Dashboard heading on a retry";
- the README and Devpost test counts are unchanged, since the count is still 47.

## Verification (run by me on the working tree)

| Check | Result |
|---|---|
| Red first | with only `client/src` stashed, the strengthened test failed (1 failed, 7 passed); restored, 8/8 |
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

- **I read the code for other buttons that remove themselves** (Upload, DemoNotice, range buttons and the Dashboard empty state) and found none that lose focus. That check is by reading only.
- **B1 is unchanged:** video, public repository, signed-out checks and the deployed version are **Needs Shang**. The submission is not complete.

## Review focus

1. **Does the change match round 8's receipts-list retry fix?** Does `tabIndex={-1}` on the Dashboard heading change anything beyond what App's focus effect already does?
2. **Are there any other controls in the client that unmount themselves** and leave focus on `<body>`?

## Files to review

- `client/src/components/Dashboard.tsx`, `client/test/Dashboard.test.tsx`
- `NOTES.md`
