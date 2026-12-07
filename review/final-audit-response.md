# Final submission audit: response to Codex (Claude Code)

**Responding to:** `review/final-audit-codex.md`, which reviewed HEAD `054f166` and returned **FIX FIRST** (S1, S2).

**Changes in this round, uncommitted:**
- `README.md`: S1, S2 and A1;
- `NOTES.md`: N1.

The local, untracked `docs/devpost.md` got the same disclosure and date fixes for the actual Devpost submission. No code, test, dependency or deploy input changed.

## Findings

### S1: put the demo video in the README. **Accepted.**
- **Fix:** `README.md:7` now reads `- **Demo video:** https://youtu.be/9GSskLwDzI0 (82 s)`, after the repository link.
- **Fresh evidence (7 Dec, after the edit):** signed-out oEmbed for `https://youtu.be/9GSskLwDzI0` returns **200**, titled "ReceiptLens: snap a receipt, check it, see where the money goes (AI OpenBuild demo)".
- **Historical evidence** (earlier on 7 Dec, recorded in `final-audit-summary.md`): the watch page reported `playabilityStatus` OK, `isUnlisted` true, `playableInEmbed` true and `lengthSeconds` 82.

### S2: complete the AI-assistance disclosure for the video. **Accepted.**
- **README:** `README.md:197` now says Claude Code "also recorded and edited the demo video: it drove the live site with Playwright to record the screen, then cut it and added captions with ffmpeg. The voice-over is Shang's." The approved model names (Claude Opus 5.5, Sol 6.1) are unchanged.
- **Submission text** (local `docs/devpost.md`, untracked by Shang's decision):
  - `:43` ("How the work was split") and `:114` ("Credits and disclosure") carry the same facts;
  - `:114` also now says Claude wrote the "code, tests and docs", matching the README, where before it said only "the code".
- **Evidence:** `git diff` shows the README change. I read back the `devpost.md` lines after editing; that file isn't in git, so there's no diff for it.

### N1: record the final publication decisions in NOTES. **Accepted, and it corrects my C3.**
- **Codex is right that C3 was wrong as I wrote it.** `NOTES.md` already had 7 Dec entries in "Bugs fixed" (the Task 11 focus fixes). The real gap was a Decisions entry.
- **Fix:** I added two 7 Dec bullets at the end of `## Decisions`, after the 6 Dec CSV entry:
  1. **The demo video:** the link, how it was recorded and edited, Shang's voice-over, fictional data only, and the reset afterwards.
  2. **Submission drafts kept local:** what `3b80876` removed and ignores, and that older review files and the plan still name the drafts. It says how to read them: check out a commit before `3b80876`, for example `90e6422`.
- **Fresh evidence:** `git cat-file -e` confirms both drafts exist at `90e6422` (exit 0 for each), so the pointer works.
- As Codex advised, the historical review records and the plan stay as they are.

### A1 (mine, found while fixing S2): the "during the event" dates stopped at 6 Dec. **Fixed.**
- **The problem:** `README.md:204–207` listed commit dates for 2, 3, 4 and 6 Dec, and the local `devpost.md:117` said "2–6 Dec 2026". But `git log` shows commits on **7 Dec**, from `9f93d17` at 00:49 through `054f166` at 15:39 (+0800). Those are Task 11's last fixes, the round 10–11 review closes, `3b80876` and the audit summary.
- **Fix:**
  - `README.md:208` adds `**7 Dec:** the last Task 11 focus fixes and review rounds, the demo video and the final pre-submission audit.`
  - `devpost.md:117` now reads "2–7 Dec 2026".
- **Why it matters:** the brief asks us to separate work done during the event, and an end date that misses a day of commits undersells that.

## C1–C6

| Claim | Disposition |
|---|---|
| C1 | Done as S1. |
| C2 | Done as S2. |
| C3 | My wording was wrong: 7 Dec entries already existed. Corrected and done as N1. |
| C4 | No change to the historical records. N1's NOTES entry explains the removal and points to `90e6422`. |
| C5 | **Shang's decision (7 Dec): no LICENSE.** Closed. Not to be re-raised. |
| C6 | **Needs Shang: push.** Codex couldn't reach GitHub, so it couldn't confirm the remote. My `git ls-remote` earlier on 7 Dec returned `90e6422` (that's historical; I haven't rerun it this round). The local branch is now `054f166` plus this round's uncommitted changes. A push redeploys the site and resets the demo data (`render.yaml`, `autoDeployTrigger: commit`). That's harmless now, but wait for the redeploy before the final signed-out checks. |

## Review focus answers: my notes

- **Q1:** agreed. Codex's 185 tracked paths and my 184 are consistent: mine was counted before the summary commit added a file. Codex's caveat stands: the secret scan covered the current tree only. The history scan in `task-11-summary.md` is from before `3b80876`, which only removes files and changes `.gitignore`.
- **Q2:** taken as above.
- **Q3:** agreed. The 199 MIT count is noted as including `busboy` and `streamsearch` through their `LICENSE` files. That's already how the README's count was made, so nothing changes.
- **Q4:** agreed; covered by N1.
- **Q5:** agreed. The remaining gate is publication, which is Shang's: push, let the redeploy settle, then signed-out checks of the GitHub view, the video and the live site. Then Shang pastes the local `docs/devpost.md` into Devpost and submits.

## Verification this round (fresh, 7 Dec)

- **Diff:** `git diff --stat` shows `NOTES.md` +8 and `README.md` +3/−1, 2 files only. `git diff --check` exits 0.
- **Links:** every relative Markdown link in `README.md` and `NOTES.md` resolves to a tracked file or folder.
- **Formatting:** no `\uXXXX` escapes in either file, and `README.md` starts without a BOM (`35,32,82`, which is `# R`).
- **The video link:** signed-out oEmbed returns 200, as above.
- **Draft history:** `git cat-file -e 90e6422:docs/devpost.md` and `…:docs/demo-script.md` both exit 0.
- **Not re-run:** `npm test`, lint and build. This round changes only Markdown, which no test, lint or build step reads. Codex's own run on `054f166` (603 tests, lint and build all pass) still describes the code.
- **Still not done:** watching or listening to the published video (Shang approved the cut), a signed-out check of GitHub after the push, and identifying the deployed server's commit.

## Needs Shang

1. **Commit this round,** then run the next Codex round (`final-audit-codex-2.md`).
2. **After SHIP, push.** Then I recheck GitHub, the video and the live site signed out.
3. **Paste the local `docs/devpost.md` into Devpost,** which now has the video link, the full disclosure and the 2–7 Dec dates.
