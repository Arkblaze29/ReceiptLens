# Review folder — Codex ↔ Claude Code

Codex reviews ReceiptLens **after every completed task** (Tasks 1–11 in the plan, plus Task 0, the planning work). Claude Code writes a summary of the task, Codex reviews it, and Claude Code evaluates the review and responds. This folder is committed to the public repo as evidence of the testing and review process.

## The cycle (one per task)

1. **Claude Code** finishes task N and writes `task-NN-summary.md` (see the template below). Then it gives Shang the commit commands and a ready-to-paste prompt for Codex.
2. **Shang commits the task**, then pastes the prompt into Codex.
3. **Codex** reviews the **committed** task (`git show HEAD`), reading the summary and the files it lists, then writes `task-NN-codex.md`.
4. **Claude Code** reads the review, evaluates every finding and writes `task-NN-response.md`. It fixes what it accepted and re-verifies.
5. **Shang commits** the fixes and the response.
6. **Codex re-reviews the committed state**, writing `task-NN-codex-2.md`, then `-3` and so on. Claude Code answers each round in `task-NN-response-2.md` (and so on), and steps 4–6 repeat.
7. **Task N+1 starts only after Codex's verdict is SHIP.** A FIX FIRST verdict always means another round.

Later rounds check that the earlier fixes really work and look for problems the fixes introduced. They don't re-raise resolved items or Shang's decisions. `NN` is two digits: `00`, `01` … `11`.

## `task-NN-summary.md` (Claude Code)

- **Task:** its number and name from the plan, plus the milestone.
- **What was done:** files created or changed, each with a one-line purpose.
- **Why:** the decisions made, alternatives rejected, and any deviation from the plan, with the reason.
- **Verification:** the commands run and their actual results (test counts, build output, curl responses). Anything that wasn't verified is stated as unverified.
- **Known gaps / risks:** what Claude Code thinks is weakest.
- **Review focus:** specific questions for Codex to answer.
- **Files to review:** an exact list of paths.

## `task-NN-codex.md` (Codex, format from the review brief §4)

1. Ranked findings: **Blocker** / **Should fix** / **Nice to have**. Each finding gets an ID (`B1`, `S1`, `N1`…), a file and line, what is wrong, and the concrete fix.
2. Answers to the summary's "Review focus" questions.
3. Second-opinion answers (a)–(d) from the review brief §3: storage, extraction approach, the Technical Execution risk, and MVP scope. Keep these to one line each when nothing has changed since the last review.
4. A one-line verdict: **SHIP** or **FIX FIRST** (and what, specifically).

Codex reviews this task's increment and the interfaces it touches. Codex doesn't edit any file outside this folder.

## `task-NN-response.md` (Claude Code)

For every finding ID:

- **Accepted**: fixed, with the files changed and the test or command that proves it.
- **Rejected**: why, with evidence (a code reference, a test, or docs). No rejection without evidence.
- **Deferred**: why it's out of scope now, and where it's tracked (NOTES.md or a later task).
- **Needs Shang**: a decision that changes the stack, the data model or the milestone order. Claude Code doesn't act on these until Shang decides.

The response ends with a short summary of what changed and whether the task's verification still holds (re-run, not assumed).

## Context for Codex

- Plan: `docs/superpowers/plans/2026-12-02-receiptlens.md`. Its "Decisions agreed with Shang" section records choices already made (e.g. JSON store accepted with ephemeral Render storage, one Render service, a shared-demo notice, a per-IP scan rate limit). Second opinions on these are welcome, but please flag them as such rather than as Blockers unless there's a concrete failure.
- Your brief: `AI OpenBuild - Receipt Scanner review plan (Codex).md` (repo root, gitignored).
- **Before reviewing task N, read the previous `task-*-response.md` files** for how your earlier findings were resolved. Don't re-raise a finding already marked Accepted (unless the fix is missing or wrong) or decided by Shang.
- The local agent files `CLAUDE.md`, `AGENTS.md`, `HANDOFF.md` and `.codex/` are gitignored (Shang's choice). They exist on disk but are not in the repo; don't flag that as an issue.
- Never ask for or paste secrets.
