# Task 09: Receipts list, detail, dashboard and demo reset (M2)

**Date:** 4 Dec 2026 · **Author:** Claude Code · **Plan:** lines 237–246 · **Builds on:** Task 08 (SHIP at `c79b0b3`, closed `f223bf3`)

## What was done
- **`client/src/components/ReceiptList.tsx`:**
  - `ReceiptRow`: one receipt as a button showing the shop, date · category, and the amount. It's shared with the dashboard's "Recent receipts".
    - A blank total reads "No total", never $0.00.
    - A missing date reads "No date"; a missing shop reads "No shop name".
    - Amounts are in the receipt's own currency (`MYR 15.00`) and are never converted.
  - `ReceiptList`: the newest-first list (the server's order), with loading, error plus "Try again", and the empty state "No receipts yet — scan one." with a Scan button.
  - **Demo data section:** "Reset demo data" with the label "Deletes all receipts and restores the 4 sample receipts."
    - An inline confirm step: "Delete every receipt and photo in this shared demo, and restore the 4 sample receipts? This can't be undone." with "Yes, reset" and Cancel.
    - On success, the list shows the reset's response and "Demo data restored."
    - On failure, the message is shown and the list reloads, because a failed reset may have done part of its work.
- **`client/src/components/ReceiptDetail.tsx`:** one receipt as a slip.
  - **Photo:** in a collapsed "Show the photo", if there is one. If the image fails to load, it reads "The photo is no longer available."
  - **Fields and lines:** date, category, currency and paid by; an items table; subtotal, tax and total (`—` for a blank optional amount, "No total" for a blank total).
  - **Notes:**
    - "No total, so this receipt isn't counted in spending totals";
    - "Not in SGD, so this receipt isn't counted in spending totals";
    - the user's note.
  - **Actions:** Edit, and Delete with an inline confirm: "Delete this receipt (and its photo)? This can't be undone." then "Yes, delete" or "Keep it". A failed delete stays on the receipt and shows the server message.
- **`client/src/components/Dashboard.tsx`:**
  - **Period selector:** This month / Last month / All time, as a button group with `aria-pressed`.
  - **Every request sends an explicit `range`.** A period with no answer yet shows "Loading…", never the previous period's figures.
  - **Total card:** "Spent this month (SGD)", the amount and "N receipts", plus a line for each reason a receipt is left out:
    - "N receipt(s) in other currencies aren't counted. Amounts are never converted to SGD." (`excludedNonSgd`);
    - "N receipt(s) have no total and aren't counted." (`missingTotal`).
  - **Breakdowns:**
    - category bars in CSS only, scaled to the largest category, with no chart library;
    - top shops with their receipt counts;
    - recent receipts, which open the detail.
  - **States:** an empty state for each period ("No receipts this month." / "last month." / "yet — scan one."), and an error with "Try again".
- **`client/src/App.tsx`:**
  - **Section tabs** under the name: Scan, Receipts, Dashboard (`aria-current="page"`).
  - **New views:** `receipts`, `detail {receipt}`, `edit {receipt}` and `dashboard`.
  - **Edit reuses `ReceiptForm`** with `draftFromReceipt`, the photo, "Save changes" and `PUT`. On success it shows the updated detail; Cancel goes back to the unchanged detail.
  - **`updated` and `deleted`** follow Task 08's `saved` pattern: a token from `latest.begin()`, then a view change only if `latest.isCurrent(token)`; errors are thrown back to the screen that asked.
  - **The "Receipt saved" screen** gained "See the dashboard".
- **`client/src/lib/display.ts`** (new, pure):
  - `formatDay` (`"2026-12-03"` becomes "3 Dec 2026", read from the string, so no time zone can shift the day);
  - `amountText` ("No total" or `formatCents`);
  - `barPercent` (0–100; negative, zero or no positive maximum gives 0);
  - `receiptsCount`;
  - `uncountedNotes`.
- **`client/src/lib/useLatest.ts`** (new): a `Latest` for one screen that is invalidated on unmount, so a late answer can't change a screen the user has left. The list and the dashboard use it with `runLatest`.
- **`client/src/lib/receiptForm.ts`:** `draftFromReceipt(receipt)` for editing. It keeps the saved category, currency, note and photo; it doesn't re-suggest a category. The item mapping is shared with `draftFromScan`.
- **`client/src/index.css`:** tabs, receipt rows, the detail slip (facts, lines and sums), the period selector, the total card, bars, top shops, confirm panels and a red `btn--danger`. It's the same till-slip design.
- **Tests:**
  - `client/test/Receipts.test.tsx` (14) and `client/test/Dashboard.test.tsx` (8) are screen tests, with `fetch` stubbed through `client/test/stub.ts` and fictional data in `client/test/fixtures.ts`.
  - `server/test/display.test.ts` (12) and 4 new `draftFromReceipt` tests in `server/test/receipt-form.test.ts` cover the pure modules; they stay in the server suite, per Shang's 3 Dec decision.

## Why: decisions and deviations
- **The confirm is inline, not `window.confirm`.** It reads better on a phone, it states the consequence in full (for reset: "in this shared demo"), and it's testable without stubbing a browser dialog. The plan says "confirm dialog"; the confirm step is there, but it isn't a modal.
- **The detail gets the receipt object from the list or dashboard; it doesn't re-fetch it** (`GET /api/receipts/:id` stays unused). This avoids a loading state on every tap.
  - The cost: in the shared demo, someone else's edit made after the list loaded isn't shown until the list reloads.
  - An edit or delete of a receipt that someone else removed answers 404, and the message is shown.
- **The reset sits on the Receipts page,** next to what it deletes. The dashboard reloads on every visit, so it shows the reset data.
- **The app still opens on Scan,** which is the main action. The masthead name still goes to Scan, so Task 08's screen tests are unchanged.
- **A receipt with no date shows "No date"** in the list and detail. Stats still place it by `createdAt` on the server.
- **Late results** (carried from Task 08 S1):
  - App-level view changes (the edit save, the delete) use App's `latest`.
  - Screen-level loads (the list, the dashboard, the reset) use the screen's own `useLatest`, so an answer to a load the user has left is dropped.
  - A reset is itself the newest request, so a list load still in flight can't bring the old receipts back.
- **Dev-only duplicate requests.** React StrictMode runs effects twice in dev, so each list and stats load is sent twice there, and the first answer is discarded as stale. Production renders once.

## Verification (run on 4 Dec, before commit)
- **`npm test`:** server 20 files, 459 tests; client 3 files, 26 tests. All pass.
- **`npm run build`:** the client's `tsc -b` and Vite build; the server's tsc and `smoke-dist: OK`.
- **`npm --prefix server run typecheck`:** clean. **`oxlint` in `client/`:** exit 0, no warnings. **`git diff --check`:** clean.
- **Mutation checks: 8 of 8 killed.** One mutant survived the first run (the dashboard showed the previous period's figures under the new label while loading), so a test was added before the re-run. Each mutant, and what killed it:
  - the late-delete guard removed;
  - the late edit-save guard removed;
  - the period check on the dashboard answer removed;
  - the dashboard's `latest` guard replaced with an always-current one;
  - the reset not made the newest request;
  - "No total" turned into `$0.00`;
  - Delete without the confirm step;
  - `draftFromReceipt` dropping the note.
- **Browser** (preview servers `api` and `web`, fictional data only, no Gemini calls):
  - **At 375 px**, starting from the dashboard's this month, $31.00 across 2 receipts:
    1. A manual receipt "Browser Check (Demo)", $5.00, Transport, was saved; "See the dashboard" then showed **$36.00**, 3 receipts, and a Transport bar.
    2. In Edit, the total was cleared and saved; the detail showed "No total" and the dashboard **$31.00**, 3 receipts, with "1 receipt has no total and isn't counted."
    3. Delete showed the confirm step without "and its photo", since this receipt has none; "Yes, delete" went to the list, and the dashboard was back to **$31.00**, 2 receipts.
  - **At 1280 px:**
    1. A MYR receipt was added through the API; the dashboard showed $31.00, 3 receipts, and "1 receipt in another currency isn't counted…".
    2. Reset with its confirm showed the 4 seed receipts and "Demo data restored."
    3. Last month showed $33.90 ($18.50 + $15.40).
    4. No console errors. Every `/api/stats` request carried `range=`.
  - **End state:** the store holds the 4 seed receipts and `uploads/` is empty.
- **Not verified in a browser:**
  - the detail's photo with a real uploaded image (the seed has none, and no scan was run); its `src` and alt text are checked in jsdom;
  - the image-failed fallback text;
  - editing a receipt that another user has deleted (the 404 message is checked in jsdom).

## Known gaps / risks
1. **Focus isn't moved on navigation.** After a tab or row press, focus stays on the pressed button or falls back to the body. A screen-reader user isn't told the view changed, except through the new `h1`. Candidate for the Task 11 polish pass.
2. **The detail can be stale in the shared demo** (see "Why").
3. **The dashboard fetches on every visit and range change,** and there's no cache. This is fine at demo scale; the stats read the whole store anyway (a known limitation).
4. **Bar widths are floats.** They are display only; money stays integer cents until `formatCents`.
5. **A negative category total draws no bar** but its amount is shown. This can only happen with a receipt whose total is negative (a refund).
6. **Top shops is keyed by the server's grouped name.** The server groups ignoring case and spacing, so names should be unique, but this relies on Task 7's grouping.

## Review focus
1. **Late results:** is there any path where an answer that arrives late changes a screen the user has left? Consider the tabs, the list, the detail, edit, delete, the reset and the range switch, including StrictMode's double effects and the reset racing the list load.
2. **The edit round trip:** does `draftFromReceipt` → `checkDraft` give back exactly the stored `ReceiptInput`? Look at nulls against `0`, quantities, negative lines, card-digit stripping on save, and `imageId`. Does editing a receipt keep Task 08's carried behaviour (currency, unpriced rows, photo errors)?
3. **Counting honesty:** is it always clear why a receipt isn't in a total (other currency, no total), on both the dashboard and the detail? Can anything show `$0.00` for an unknown amount?
4. **Destructive actions:** are the delete and reset confirms clear enough, and is the reset's "shared demo" wording right?
5. **The deviations** (inline confirm, no re-fetch for the detail, reset on the Receipts page): are any of them a problem?

## Files to review
- `client/src/App.tsx`
- `client/src/components/ReceiptList.tsx`
- `client/src/components/ReceiptDetail.tsx`
- `client/src/components/Dashboard.tsx`
- `client/src/lib/display.ts`
- `client/src/lib/useLatest.ts`
- `client/src/lib/receiptForm.ts` (`draftFromReceipt`, `itemDrafts`)
- `client/src/index.css` (the Task 9 block)
- `client/test/Receipts.test.tsx`, `client/test/Dashboard.test.tsx`, `client/test/stub.ts`, `client/test/fixtures.ts`
- `server/test/display.test.ts`, `server/test/receipt-form.test.ts` (the `draftFromReceipt` block)
- `NOTES.md` (the Task 9 entry)
