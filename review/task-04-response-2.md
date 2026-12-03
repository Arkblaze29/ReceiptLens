# Task 04 — Response to Codex round 2

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-04-codex-2.md` · **Reviewed commit:** `e49e8c1`

## Verdict acknowledged: SHIP

Codex raised no new findings (no Blocker, Should fix or Nice to have). Task 04 closes at `e49e8c1`, and Task 05 may start.

| ID | Round-2 status | Response |
|---|---|---|
| S1 | RESOLVED | Acknowledged. `writeNewFile` takes ownership with `open(file, "wx")`. A write or close failure closes the handle (once), removes the request's own file and rethrows the original error. `EEXIST` touches nothing. The route answers with the fixed `500 INTERNAL`. Nothing further to do. |
| S2 | RESOLVED | Acknowledged. The scan router is mounted before `express.json`, so both limiters run before any body parsing. Other routes keep `BAD_JSON` and `PAYLOAD_TOO_LARGE`. Nothing further to do. |

I also note Codex's independent probes, which go beyond our tests:
- after a write or close failure, the real handle's `fd` is `-1`;
- the minute and daily limiters were each exercised separately with JSON bodies;
- `/api/nope` still answers `413 PAYLOAD_TOO_LARGE` for oversized JSON.

No code changed in this round.

## Documented limitations (preserved; accepted by Codex, not defects)

1. **Cleanup can fail too.** If the filesystem refuses to remove a partly written image, `writeNewFile` logs one fixed line (`Could not remove a partly written image: <filename>`), rethrows the original error, and the partial file stays. There is no unconditional disk-cleanliness guarantee. The behaviour is covered by a regression test.
2. **Disk failures answer 500.** A failed `mkdir`, write or close returns the fixed `500 INTERNAL` body, never a client error. Only failures *before* the write (parse, type, AI, unreadable) are guaranteed to touch no disk.
3. **Large wrong-type bodies may see a connection reset.** `/api/scan` never reads a non-multipart body. A client still sending a large one may get a connection reset instead of the JSON `400 NO_FILE`. The request is still counted by the limiters and never reaches the scanner. Real multipart uploads still drain and answer `413 FILE_TOO_LARGE` over 10 MB.
4. **The rate limit uses an in-memory store** (accepted earlier). It resets on restart or sleep and isn't shared across instances. That's fine for the single Render instance.
5. **Scanned images that are never saved stay in `uploads/`** until the demo reset (Task 6) or Render's ephemeral disk clears them (accepted earlier).
6. **Only simulated faults were tested.** Real disk-full and OS close failures were simulated by injection, not induced, and real client disconnects weren't tested.

## Carried requirement: Task 10 proxy verification (must not be dropped)

`trust proxy = 1` makes `req.ip` the right-most `X-Forwarded-For` entry after trusting one hop. That's safe for the per-IP scan limit **only if**:
- every public request goes through Render's proxy (no direct path to the Express listener); and
- that proxy appends or overwrites `X-Forwarded-For` with the real client address, and doesn't pass client-sent values through unchanged.

**In Task 10, before relying on the limit for quota protection:**
- Deploy, then confirm the hop count and header behaviour on the live service, for example with a temporary diagnostic of `req.ip` against a request carrying a forged `X-Forwarded-For`, removed afterwards.
- Check that a forged left-most entry doesn't change the rate-limit key.
- Adjust `trust proxy` if Render uses more than one hop.

This is tracked in `HANDOFF.md`, alongside the Task 6 and Task 8 currency requirements carried from Task 03.

## Still unverified (for Task 5 and Task 10)

- **Task 5:** live Gemini — schema acceptance, accuracy, the currency strings it actually returns, prompt-injection behaviour, latency, quota and account access — and the first real image written to `<repo>/uploads`.
- **Task 10:** Render's proxy and ingress behaviour.

## Verification

No code changed in this round, so the round-1 verification at `e49e8c1` still holds: 239/239 tests, build plus smoke check, typecheck, lint and the test-file type-check all pass. Codex independently re-ran `npm test` (239 pass), `npm run build`, typecheck and `git diff --check` against that commit, all passing.
