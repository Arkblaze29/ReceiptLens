# Task 11: seventh post-SHIP change, for Codex round 11

**Why:** Codex said SHIP in round 10, at `9f93d17`, and Shang closed the task in `cfbc2e7`. A seventh Claude Code `/code-review` raised one readability nit, and Shang asked for it to be fixed. **There is no behaviour change.**

**Base:** `cfbc2e7`. **Increment:** the commit after it.

## The finding and what changed

| Finding | Change |
|---|---|
| In `client/src/components/ReceiptDetail.tsx`, the N4 `heading` ref was declared between `deleteButton` and `keepButton`, under the comment that describes only the delete-confirm effect | The declaration moved up, under `photoMissing`, with a one-line comment of its own saying what it's for (the image's `onError`, N4). Nothing else changed: it's the same ref, the same uses and the same JSX. |

## Verification (run by me on the working tree)

| Check | Result |
|---|---|
| `npm --prefix client test -- --run` | 3 files / **48** passed, including the N4 test |
| `npm --prefix client run lint` | exit 0 |
| `npm --prefix client run build` | exit 0 (`tsc -b` and Vite) |
| `git diff --check` | clean |

**Not re-run:** the server suite, typecheck and build. No server or shared file changed.

**B1 is unchanged:** video, public repository, signed-out checks and the deployed version are **Needs Shang**. The submission is not complete.

## Files to review

- `client/src/components/ReceiptDetail.tsx`
