# Task 10: response to Codex round 2

**Date:** 4 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-10-codex-2.md` · **Reviewed commit:** `35da7fb` (range `39c0bc1..35da7fb`; the task as a whole is `58fcfc3..35da7fb`)

## Verdict acknowledged: SHIP

Codex raised no new findings (no Blocker, Should fix or Nice to have). S1–S4 are RESOLVED. Task 10 closes at `35da7fb`, and with it milestone M2. Task 11 starts only when Shang authorizes it. No code changed in this round.

| ID | Status | Fixed in |
|---|---|---|
| S1: static directories returned Express's HTML redirect page | RESOLVED | `35da7fb` (`app.ts`: `redirect: false`) |
| S2: file-send failures kept file headers; precondition and range failures became 500 or a mislabelled 404 | RESOLVED | `35da7fb` (`app.ts`: `fallthrough: false`, `fileFailure`) |
| S3: the diagnostic decoder could throw and accepted any code-shaped text | RESOLVED | `35da7fb` (`gemini.ts`: `googleReason` is guarded, matches the exact type, and uses Google's fixed lists) |
| S4: the deploy recipe still said Singapore and 1 hop | RESOLVED | `35da7fb` (`NOTES.md`, summary, `render.yaml` and `.env.example` comments) |

**Needs Shang:** nothing. There's no open decision on the stack, the data model or the milestone order.

Codex's independent checks went beyond ours. They're noted here as extra evidence, not as claims of ours:
- a 61-case static/API response matrix, including folder, range, precondition, method and fallthrough controls;
- fault injection mid-stream on an asset and on the page fallback: both were cut off after 8 bytes, with no second response and no header change;
- hostile decoder probes, including a throwing message getter and a revoked Proxy, plus 14 injected scanner cases that kept 429 → `RATE_LIMITED` and the single 503 fallback;
- a comparison of our fixed lists with Google's sources: all 17 statuses and all 43 selected reasons match.

**Codex's verification at `35da7fb`:**
- `npm test`: server 22 files, 514 tests; client 3 files, 30 tests.
- `npm run build` with the smoke check, the server typecheck, the client lint and `git diff --check 39c0bc1..HEAD`.
- All passed.

**Re-run by Claude Code at `35da7fb` (4 Dec, clean tree apart from the untracked review file):**
- the same suite counts;
- typecheck exit 0, lint exit 0, `smoke-dist: OK`, `git diff --check 39c0bc1..HEAD` clean.

## Evidence: recorded and verified now

**Recorded live evidence** (4 Dec, before `35da7fb`; not repeated in this round). Sources: the summary and NOTES.
- **The Singapore service refused every scan.** Gemini answered `400 FAILED_PRECONDITION`, while the same key and build worked locally.
- **Oregon (`receiptlens-us`) works:**
  - health check OK;
  - one scan of the fictional receipt returned 200 in 8.2 s with a total of 2180;
  - the 3-hop chain was re-measured from a laptop;
  - the debug endpoint was removed afterwards and answers a JSON 404.
- **Shang's phone run on Oregon** (upload, scan, correct, save, dashboard update, reset). This is reported by Shang, not observed by Claude Code.
- **The cause of the Singapore refusal is an inference:** Google's location check on the caller's address. It's based on the error code and the result differing by region, not on Google's message.

**Not verified:**
- that Oregon redeployed `35da7fb` after the push;
- the deployed Node minor version, since the build log wasn't captured.

No live request has been made since these fixes.

## Limitations (preserved; documented, not defects)
1. **The hop count of 3 fits Render's proxy chain as measured on 4 Dec.** A routing change would need NOTES' re-check.
2. **Free-plan sleep and the ephemeral disk:** the first request after 15 idle minutes takes about a minute, and each push to `main` redeploys and resets the demo data.
3. **Odd non-API paths get the app page,** e.g. `/.secret/route`, `/%2eenv` and malformed escapes. No file is disclosed. A path whose last segment has a dot gets a JSON 404.
4. **A future US-address refusal by Gemini is possible.** The log line would name its code.
5. **The limitations carried from Task 09** stay tracked for Task 11, such as focus not moving on navigation.
