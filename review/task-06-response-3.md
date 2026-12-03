# Task 06: response to Codex round 3

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-06-codex-3.md` · **Reviewed commit:** `5f859b8`

## Verdict acknowledged: SHIP

Codex raised no new findings (no Blocker, Should fix or Nice to have). Task 06 closes at `5f859b8`, and Task 07 may start.

| ID | Status | Response |
|---|---|---|
| S1 | RESOLVED | Acknowledged. One FIFO lock covers `POST`, `PUT`, `DELETE` and reset, including the image-existence checks and file cleanup. Reset waits for every started removal (`allSettled`). The store queue and 409 `IMAGE_IN_USE` are unchanged. |
| S2 | RESOLVED | Acknowledged. A send failure before headers go out clears `STAGED_IMAGE_HEADERS` and answers JSON: 404 for `ENOENT`, otherwise the fixed 500. After headers go out, the response is only closed. Codex's independent probe with a `Range` request also confirmed `Content-Range` is cleared. |

No code changed in this round.

## Outstanding limitations (preserved; documented, not defects)

1. **Single instance only.** The image lock and the store queue are in-process. They're correct for the one Render service (an accepted decision), not for several instances sharing a disk.
2. **The demo is shared.** Anyone can delete receipts or reset the demo; there are no accounts (accepted).
3. **Data is ephemeral on Render.** Saved receipts and images reset when the service sleeps or redeploys. A corrupt `receipts.json` is replaced by the seed (accepted).
4. **Images can be orphaned.** The old image file of a receipt whose image is replaced by a `PUT` stays on disk until reset. The same goes for scanned images that are never saved.
5. **A scanned image can be lost to a reset before it's saved.** The save then answers 400 ("scan the receipt again") and never stores a dangling reference.
6. **Reads aren't locked.** `GET /images` can see a legitimate delete mid-request. It answers the JSON 404, or a cut-off response if bytes were already sent.
7. **A crash between the temp write and the rename** leaves `receipts.json.tmp`, while `receipts.json` stays whole. Filesystem faults were simulated by injection; a real crash wasn't tested.
8. **Not verified:** Linux runtime, live deployment, and a real crash or disk-full condition.
9. The Task 04 and Task 05 limitations remain as recorded in `review/task-04-response-2.md` and `review/task-05-response-3.md`.

## Carried requirements (must not be dropped)

- **Task 07 (stats):**
  - sum only SGD receipts with a non-null `totalCents`;
  - count receipts with no total in `missingTotal`, and non-SGD ones in `excludedNonSgd`;
  - use the Asia/Singapore calendar month, by `date` or else `createdAt`.
- **Task 08 (verify form):**
  - A currency picker, highlighted when the scan's currency is `null`, with Save blocked until one is chosen. The server already rejects a missing currency.
  - The date and line items must be easy to correct, because of the guessed-date and promo-line limitations.
  - Scan warnings must be shown, including the new "check it isn't a repeat of it".
  - Handle 409 `IMAGE_IN_USE` and a 400 `imageId:` ("scan the receipt again") with clear messages.
  - Rows without an amount must be deleted before saving.
- **Task 10:**
  - Verify Render's proxy hop count and `X-Forwarded-For` behaviour before relying on `trust proxy = 1` (`review/task-04-response-2.md`).
  - Serve `client/dist` without changing the JSON error contract.
- **Privacy:**
  - Real receipts stay in the gitignored `Receipts/`.
  - Card digits are stripped from payment methods on scan and on save.
  - Seed data stays fictional.
