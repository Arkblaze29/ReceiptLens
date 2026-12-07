# ReceiptLens — final pre-submission audit

**Reviewed:** committed HEAD `054f166bc8638d6b061def107cfd9fa4be595b32`, 7 Dec 2026 (Asia/Singapore). Whole tracked tree, not another Task 11 increment review. Read `review/README.md`, the Codex review brief, all Task 11 responses and `review/final-audit-summary.md`.

HEAD adds the audit summary. `3b80876` adds ignore rules and removes the two submission drafts from the index. Compared with `90e6422`, no application, test, dependency, deployment or build input changed. Starting tracked worktree/index were clean; local `origin/main` is `90e6422`, two commits behind HEAD.

## 1. Ranked findings

### Blocker

None found in the committed code or tracked-data audit. Final publication/access checks remain an owner completion step below.

### Should fix

**S1 — Expose the published demo video in the README (C1).** `README.md:5–7` links the live app and repository but omits the completed video. A judge starting at the README must search the review audit summary to discover it. Add `- **Demo video:** https://youtu.be/9GSskLwDzI0` alongside the other top-level links. This is a discoverability/submission completeness fix; I am not asserting a hackathon rule that the video must specifically appear in the README.

**S2 — Complete the AI-assistance disclosure for the demo video (C2).** `README.md:196` describes Claude's code, tests and docs but omits the newly reported screen recording and video editing. The summary records Claude driving Playwright and editing with ffmpeg, with Shang supplying the voice-over. Extend the disclosure to state that split explicitly, preserving the approved model names. Apply the same factual disclosure to the local Devpost text before submission; it need not be tracked again. The new audit summary documents the work, but the main credits and submitted disclosure should also cover it.

### Nice to have

**N1 — Record the final publication decisions in the build notes (qualified C3/C4).** `NOTES.md:5` begins Decisions; `NOTES.md:80–82` already contains **7 Dec** bug entries, so C3's literal claim that there is no 7 Dec entry is false. What is missing is the video-production attribution and Shang's decision to keep the video work and two drafts local. Add one short Decisions entry, optionally linking the video, explaining that the removed drafts remain available in history before `3b80876`. This gives readers context for old review/plan references without rewriting historical reports.

## 2. Review focus answers

### Q1 — Tracked content and missing public-repository material

No inappropriate tracked artifact found. `git ls-files` contains **185 paths** at this HEAD, versus 184 before the summary was added. No real `.env`, live receipt store, personal-receipt directory, uploads, recordings, video workspace, Playwright output, local agent instructions/handoffs, dependencies or build output is tracked. The only environment file is the placeholder-only `server/.env.example`.

The tracked-text scan found no Google/OpenAI/GitHub key-shaped values, private-key headers or email addresses. The only `GEMINI_API_KEY=` assignments are the README's `...` instruction and the example placeholder. This is a current-tree scan, not a guarantee about every possible secret format or an exhaustive Git-history audit.

I visually inspected all five tracked raster images: three app screenshots showing fictional seed data, the fictional adversarial receipt and its deliberately blurry counterpart. The seed JSON and evaluation HTML contain fictional data. The committed plan and `review/` are intentional project/review evidence, not accidental private agent files. No TODO/FIXME was found outside review records.

The repo has the source, lockfiles, runnable commands, environment template, deployment blueprint, screenshots, representative AI input/output, testing evidence, limitations and credits needed to understand and reproduce the project. The missing public-facing pieces are S1/S2. No extra framework, feature, CI setup or licence choice is required by this audit.

### Q2 — C1–C6 assessment

| Claim | Independent assessment |
|---|---|
| **C1** | Confirmed; S1. The video is mentioned in the new summary, but not in the README. |
| **C2** | Confirmed as an incomplete main disclosure; S2. Preserve Shang's voice-over credit and update the actual submission text too. |
| **C3** | Partly correct; N1. There are existing 7 Dec notes, but no entry for these final decisions. |
| **C4** | Historical path references remain, including the plan's `docs/devpost.md` reference at `docs/superpowers/plans/2026-12-02-receiptlens.md:265`. They are code-formatted paths, not broken Markdown hyperlinks in the audited tree. Preserve the records and explain the removal; do not restore the drafts or rewrite old reports. |
| **C5** | No repository LICENSE is tracked. Treat choosing a project licence as an optional Shang decision, not a submission blocker or permission to add MIT automatically. Dependency attribution is a separate matter and remains present. |
| **C6** | Consistent with Shang's report and local refs: HEAD is two commits beyond local `origin/main=90e6422`. A fresh `git ls-remote origin refs/heads/main` failed because this sandbox could not connect to GitHub, so I cannot independently certify the current remote ref. Shang should publish the final reviewed commits and check the resulting public view. `render.yaml` still uses `autoDeployTrigger: commit`; account for the documented redeploy/reset before final live checks. |

### Q3 — README claims versus code and measured results

The checked technical claims remain supported:

- **Tests:** freshly reproduced 555 server tests / 23 files and 48 client tests / 3 files, matching `README.md:123`. The scanner/transport and client tests use injected fakes; these checks made no Gemini calls.
- **Models/schema/fallback:** `server/src/lib/gemini.ts:12–14`, `RESPONSE_SCHEMA` and the scanner at `:250–263` match the primary/fallback names and the single fallback on 404/503, never 429. Categories are selected by server keywords, outside the model's output schema. The approved coding/review model names are preserved as recorded project attribution, not independently inferred from source.
- **Money/totals/currency:** `shared/money.ts` parses decimal components to integer cents; `shared/totals.ts` uses exact BigInt sums and checks items or items plus tax. `server/src/lib/stats.ts:43–55` excludes non-SGD and missing totals rather than converting or treating blanks as zero. Currency defaults/warnings and payment-digit stripping match `gemini.ts`, `validate.ts` and `payment.ts`.
- **App/storage/security boundaries:** README functionality matches the upload component, scan/receipt routes, CSV implementation and queued store. Uploads have a 10 MiB cap and magic-byte checks, generated image IDs constrain paths, model output is validated, and scan limits are 8/minute and 60/day. Shared public data and the temporary single-service deployment remain accepted constraints.
- **Measured extraction/limitations:** README's five-receipt results, fixed GST/subtotal/category issues, still-guessed date and misaligned promo lines match the recorded NOTES evaluation. They are historical observations, not fresh accuracy measurements. The 6 Dec representative output remains explicitly dated; it need not be replaced by the 7 Dec video take. No universal prompt-injection, accuracy or spreadsheet-import guarantee is added.
- **Dependencies:** direct resolved versions and client licence counts match the lockfiles. The server lockfile has 260 entries, with 197 explicitly labelled MIT and two without a licence field (`busboy`, `streamsearch`); their installed LICENSE files supply the MIT terms, supporting the README's total of 199 MIT. The count is not a literal sum of lockfile licence fields alone.

S1/S2 are the substantive README updates needed for the newly completed video work. This audit did not freshly measure Render lifecycle behavior, live model accuracy, real screen-reader speech, browser focus edge cases or CSV imports.

### Q4 — Effect of untracking the drafts

No build or runtime dependency breaks. The README and NOTES do not link to the removed drafts. Every relative Markdown link/image in the tracked Markdown resolves to a tracked file or directory. Historical reviews and the build plan still mention the drafts as paths; a reader manually navigating those paths on current main will not find them. N1's context/history note is enough. Their removal is Shang's accepted decision and does not justify restoring them.

### Q5 — Anything else blocking submission?

No additional code, tracked-privacy or repository-content blocker found beyond S1/S2's documentation fixes. Before submitting, Shang still needs to publish the final reviewed state and confirm the actual submission fields contain the video/repo/live links and full disclosure. Recheck those links signed out after publication and allow any triggered redeploy to settle. This is the final publication gate, not a reopened Task 11 code finding.

The new summary supplies dated evidence of public access, video playability and matching client assets. I have not independently watched/listened to the published cut, rechecked signed-out access or identified the deployed server commit. The regenerated client asset names match the summary, but matching client assets plus `/api/health` does not prove the server commit. Do not describe this audit as fresh end-to-end deployment/video certification.

## 3. Second opinions

- **(a) Storage:** keep the queued JSON store for this accepted single-process, temporary demo; SQLite migration is unnecessary before submission.
- **(b) Extraction:** Gemini vision remains justified for build speed and structured receipt extraction; the recorded failure cases justify human correction, not a late OCR rewrite.
- **(c) Technical Execution:** shared ephemeral data and limited evaluation remain the principal constraints; their disclosure and the tested validation/recovery paths matter more than new architecture now.
- **(d) Scope:** MVP plus receipt-level CSV is sufficient; finish submission evidence and disclosure, with no extra feature added or existing work cut.

## 4. Independent verification

### Tests

`npm test` — **PASS**, exit 0: server **23 files / 555 tests**, client **3 files / 48 tests**, **603 total**.

### Client lint

`npm --prefix client run lint` — **PASS**, oxlint, no diagnostics.

### Production build

`npm run build` — **PASS**, exit 0: client TypeScript/Vite, server compilation and `smoke-dist: OK`, including local socket serving. Generated client assets: `index-ByJHYB14.js`, `index-BwbhouHb.css`, matching the summary's reported deployment assets.

### Repository and documentation checks

`git show HEAD`, `git show 3b80876`, `git ls-files`, committed-change comparison, tracked-text/privacy scan, relative Markdown path validation and `git diff --check 90e6422..HEAD` completed. No app source changed during this review. No standalone server typecheck, dependency installation or fresh online vulnerability audit was performed; server compilation passed in the full build. Optional image-metadata inspection could not run because Pillow is absent; no tool was installed, and no metadata-cleanliness claim is made.

Git commands used a per-command safe-directory exception for the sandbox's different file owner; no global Git setting was changed. No secrets/server `.env` were read. No live-site/Gemini calls, commits, pushes, publication or deployment were performed. Only this report was authored; the requested build/tests regenerated their normal ignored artifacts.

**FIX FIRST — address S1 (README video link) and S2 (complete video AI-assistance disclosure), then finish Shang's final publication/access gate.**
