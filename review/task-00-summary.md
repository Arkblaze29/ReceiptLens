# Task 00 — Planning (pre-M0)

**Date:** 2 Dec 2026 · **Author:** Claude Code · **Milestone:** before M0. No code has been written yet.

## What was done

| File | Purpose |
|---|---|
| `docs/superpowers/plans/2026-12-02-receiptlens.md` | The implementation plan: 11 tasks across M0–M3, with interfaces, test cases and the decisions agreed with Shang |
| `review/README.md` | The per-task review protocol between Codex and Claude Code |
| `CLAUDE.md` | Repo guidance for future Claude Code sessions (planned commands and architecture, hard constraints, the review cycle) |
| `HANDOFF.md` | Progress state (it'll be gitignored once the repo exists) |

## Why — decisions and deviations from the brief

1. **The storage premise was wrong, and it's accepted as a limitation.** The brief says the JSON store "survives restarts". On Render's free tier the filesystem is ephemeral (wiped on spin-down, restart and redeploy), and free services can't attach a persistent disk ([render.com/docs/free](https://render.com/docs/free), [render.com/docs/disks](https://render.com/docs/disks)). Shang chose to keep the JSON store. The server re-seeds when the store is missing, and the limitation is documented. Alternatives offered and declined: per-browser IndexedDB storage, and Render free Postgres.
2. **A shared public demo means privacy exposure.** All visitors share one store, so the UI will show a notice: "Shared public demo — don't upload personal receipts. Data resets when the server sleeps." (Shang agreed.)
3. **The Gemini key could be spent by anyone.** The plan adds a per-IP rate limit to `/api/scan`: 8 per minute and 60 per day, with `trust proxy` set for Render. (Shang agreed.)
4. **One Render service instead of the brief's two.** Express serves the built client. This removes CORS and gives one URL and one cold start. (Shang agreed. It deviates from brief §3.)
5. **Gemini returns amounts as strings exactly as printed.** `toCents` converts them with string arithmetic, so no float ever touches money. Anything with more than 2 decimals becomes `null` rather than being rounded silently.
6. **The totals check accepts GST-inclusive receipts.** A receipt matches if the items sum equals the total, or the items sum plus tax equals the total, or the subtotal path agrees. Singapore receipts often print GST that is already included in the total.
7. **Shared `shared/` folder.** One copy of the types, money, category and totals logic, used by both client and server. This avoids the duplicate validation your brief §2.5 warns about. It's paid for with a slightly odd server output path (`rootDir: ".."`).
8. **Dependency injection via `createApp(deps)`.** Route tests use a fake scanner, so tests never call Gemini.
9. **Seed dates are stored as day offsets.** They're turned into real dates on load or reset, so the "this month" view is never empty during judging.
10. **Verified:** `gemini-3.5-flash-lite` is a stable model ID. It **rejects `temperature`, `top_p`, `top_k` and prefilled model turns**, so these are banned in the plan ([ai.google.dev model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite.md.txt)).

## Verification

- Web search confirmed the Gemini model ID and its parameter restriction, plus Render's ephemeral free-tier disk.
- Self-review of the plan against the brief: every brief §2 feature (1–8) maps to a task, and type and interface names are consistent across tasks.
- **Unverified:**
  - whether the fallback model `gemini-3.1-flash-lite` exists;
  - whether Vite `server.fs.allow: ['..']` plus server `rootDir: ".."` builds cleanly (checked in Task 1);
  - the exact `@google/genai` config keys for structured output and timeouts (checked against docs in Task 3);
  - the current major versions of Express and Node LTS (checked in Task 1).

## Known gaps / risks (Claude Code's own assessment)

- The `shared/` cross-folder import is the most likely M0 snag. The fallback is a small npm workspace.
- Rate limiting by IP is weak behind carrier NAT and easy to rotate around. It's a cost guard, not security.
- The JSON store loads and rewrites the whole file on every write. That's fine for a demo, but it's O(n) per write.
- There's no image downscaling before the Gemini call. Large phone photos raise latency and token cost.
- The scan endpoint saves the image before the user decides to save the receipt, so abandoned scans leave orphan images. Render's ephemeral disk clears them anyway.

## Review focus — questions for Codex

1. Is any decision above wrong or risky enough that it should change **before** M0 starts?
2. Is the `checkTotals` rule (plan Task 2) correct for real Singapore receipts? Look for missed cases: service charge, discounts and rounding lines.
3. Does the plan's handling of prompt injection and unreadable receipts (Task 3) meet your brief §2.3?
4. Is any brief or Devpost requirement missing from the plan?
5. Your second-opinion questions (a)–(d) from your brief §3.

## Files to review

- `docs/superpowers/plans/2026-12-02-receiptlens.md` (main)
- `review/README.md`
- `CLAUDE.md`
- For reference: `AI OpenBuild - Receipt Scanner build plan (Claude Code).md` (the brief) and `AI OpenBuild - Receipt Scanner review plan (Codex).md`
