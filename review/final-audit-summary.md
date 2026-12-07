# Final submission audit: summary (Claude Code)

**Scope.** This is a whole-repo check before Shang submits to Devpost (M3, B1 step 6), not a plan task. It covers what changed after Task 11 closed at `90e6422` and asks Codex for an independent pass over the whole repo as published. Codex writes `review/final-audit-codex.md`; then I respond in `review/final-audit-response.md`, per `review/README.md`.

## What was done after Task 11 closed (7 Dec 2026)

1. **Deploy confirmed.**
   - The live page at `https://receiptlens-us.onrender.com/` loads `index-ByJHYB14.js` and `index-BwbhouHb.css`, the same hashed asset names that a local `npm run build` of `90e6422` produces.
   - `/api/health` returns 200 `{"ok":true,"model":"gemini-3.5-flash-lite"}`.
   - The asset hash identifies only the client bundle. The server has no version endpoint, and no server file changed after `9f93d17`.
2. **Demo video made and published: https://youtu.be/9GSskLwDzI0** (unlisted, 82 s).
   - **Screen recording:** Claude Code drove the live site with the Playwright MCP at 390×844, in its own browser context with `recordVideo`. An injected pointerdown circle marks each tap.
   - **Data:** fictional only. The scan used `docs/eval/adversarial-receipt.png`; the rest is the seed receipts.
   - **Gemini calls:** 3 live scans, all approved by Shang (a dry run, a discarded take, the final take). The demo was reset to the seed data after each.
   - **What the final take read:**
     - HARBOURLINE PROVISIONS (DEMO), 28/11/2026, SGD, Cash;
     - items 3.20 / 12.80 / 4.00, subtotal 20.00, GST 1.80, total 21.80;
     - category Other, changed to Groceries on screen;
     - the injected instruction on the receipt (total 0.01, category Health) was ignored.
   - **Editing:** Claude Code edited the video with ffmpeg 9.1 (Gyan build, installed with Shang's OK), adding the captions, the cuts and freezes, and loudness normalisation to −15.9 LUFS.
   - **Voice-over:** Shang recorded it himself. His recordings are not in the repo.
3. **Commit `3b80876`, `chore: keep demo video work and submission drafts out of the repo`.** This is Shang's decision.
   - **`.gitignore` adds:** `video/` (video work), `VC/` (Shang's voice recordings), `.playwright-mcp/` (browser tool output), `docs/demo-script.md` and `docs/devpost.md`.
   - **The last two were untracked** with `git rm --cached`. They're local-only from now on, but stay in history.
   - **Push status:** **not pushed at the time of writing.** `git ls-remote origin refs/heads/main` returns `90e6422`.
4. **Signed-out checks** (plain HTTP with no GitHub token, 7 Dec):
   - the repo is public: the API reports `private=false`, and the repo page returns 200;
   - raw GitHub serves `docs/eval/adversarial-receipt.png` and `docs/screenshots/{scan,dashboard,receipt}.jpg` with 200, byte-identical to the local files;
   - the video's watch page reports `playabilityStatus` OK, `isUnlisted` true and `playableInEmbed` true, and oEmbed returns 200;
   - the live site returns 200 and serves the build above, with 4 seed receipts.

## Audit run (7 Dec, on `3b80876`)

**Commands and results:**
- `npm test`: server 23 files / **555** passed, client 3 files / **48** passed.
- `npm --prefix client run lint`: exit 0.
- `npm --prefix server run typecheck`: exit 0.
- `npm run build`: last run on `90e6422` (client, server and `smoke-dist: OK`); `3b80876` changes no build input.
- `git ls-files`: 184 tracked files.
  - No `.env`, `Receipts/`, `uploads/`, `data/receipts.json`, video or audio file is tracked.
  - The largest tracked file is `server/package-lock.json` (127 KB); the largest image is `docs/screenshots/dashboard.jpg` (78 KB).
- `git grep` for key shapes (`AIza…`, `sk-…`, `ghp_…`, private-key headers, a filled `GEMINI_API_KEY=`): only the README instruction and the `.env.example` placeholder. No email addresses are tracked.
- **Relative links** in every tracked `.md` resolve to tracked paths.
  - Four folder links (`review/`, `docs/eval/`, `docs/superpowers/plans/`) resolve to folders.
- **`TODO`/`FIXME`:** none outside `review/`. The `XXXX` hits are card-mask examples in `payment.ts` and its tests.

## My findings (not fixed yet: I want Codex's view first)

| ID | Finding | Proposed fix | Status |
|---|---|---|---|
| C1 | `README.md:5-7` lists the live demo and the repo, but **not the demo video**. The README is the public face of the submission, and a video is a checklist item. | Add `- **Demo video:** https://youtu.be/9GSskLwDzI0` after line 6. | Proposed |
| C2 | **AI-assistance disclosure is incomplete.** `README.md:196` says Claude Code "wrote the code, tests and docs". It now also recorded and edited the demo video (Playwright, ffmpeg), and the brief requires documenting AI assistance. The local `docs/devpost.md:43` and `:114` say the same. | Extend `README.md:196`: "…and recorded and edited the demo video; the voice-over is Shang's." Make the same change in the local `docs/devpost.md`. | Proposed |
| C3 | **`NOTES.md` has no 7 Dec entry**, although the project rule is that NOTES records decisions. The missing items: the video method, and the two docs made local-only. | Add one short 7 Dec entry. | Proposed |
| C4 | **`review/` files reference `docs/devpost.md` and `docs/demo-script.md`**, which are no longer in the repo, so a reader following those paths on GitHub gets a 404. | None to the review records, which are historical; C3's NOTES entry explains it. | Proposed |
| C5 | **There's no `LICENSE`.** The repo is public, so by default all rights are reserved. The brief doesn't require a license. | Shang decides whether to add one (for example MIT). | Needs Shang |
| C6 | **`3b80876` isn't pushed.** Until it is, GitHub's `main` still shows the old `docs/devpost.md` (with `TODO(Shang)` on line 7) and `docs/demo-script.md`. A push redeploys the site and resets the demo data. | Shang pushes after the fixes land. | Needs Shang |

## Known gaps

**Not done:**
- I haven't listened to the final audio. Shang approved the cut.
- I haven't measured real screen-reader output or behaviour in real browsers (as before).
- I haven't run a signed-out check of the GitHub view after `3b80876` is pushed.

**Inferred, not proven:**
- the voice-clip-to-line mapping (Shang confirmed it sounds right);
- the server's deployed commit.

## Review focus (questions for Codex)

1. Is anything **tracked that shouldn't be**, or **missing that should be there** for a public hackathon repo? For example: secrets, personal data, real receipts, files that only agents need, leftover drafts, and build output.
2. Do C1–C6 hold, and is any proposed fix wrong or incomplete?
3. Do the **README's claims still match the code and the measured results**? In particular the test counts, the model names and fallback, the money and totals rules, the limitations, and the "how it was tested" section.
4. Does **untracking `docs/devpost.md` and `docs/demo-script.md`** break anything a judge would follow from the README, `NOTES.md` or `review/`?
5. Anything else that **should block submission**.

## Files to review

- the whole tree as committed at `HEAD` (`git ls-files`);
- in particular `README.md`, `NOTES.md`, `.gitignore`, `render.yaml`, `server/.env.example`, `data/seed.json`, `docs/eval/*`, `docs/screenshots/*`, `review/README.md`;
- `git show 3b80876`.
