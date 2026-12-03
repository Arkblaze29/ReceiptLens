# Task 08: Client scan and verify flow (M2)

## What was done
- **`client/src/lib/api.ts`:** one `request()` helper and the typed `api` object: `health`, `scan`, `listReceipts`, `getReceipt`, `createReceipt`, `updateReceipt`, `deleteReceipt`, `stats`, `resetDemo`, `imageUrl`.
  - Every non-2xx answer becomes `ApiFailure { code, message }`, read from the `{ error: { code, message } }` shape.
  - These become a fixed `ApiFailure`, never a raw parse error or a `null` result:
    - a network failure (`NETWORK`);
    - an error body that isn't that shape (`HTTP_<status>`);
    - a 2xx that isn't JSON (`BAD_RESPONSE`).
    - Not checked in the browser.
- **`client/src/lib/receiptForm.ts`:** the form's pure logic, with no React or DOM.
  - `ReceiptDraft`: string fields exactly as typed, plus `imageId`.
  - `draftFromScan(scan)`: amounts in cents become text. A `null` currency becomes `''`, so the picker starts empty and highlighted.
  - `emptyDraft()`: for manual entry. SGD, Other, one blank row.
  - `checkDraft(draft)` returns `{ errors, input | null, totals, blankTotal }`.
    - Money is parsed with `parseMoneyInput`: integer cents, no floats.
    - Blank optional fields become `null`, never 0.
    - A blank item amount is "Required". The currency must be 3 letters. A quantity must be a number above 0.
    - `input` is non-null only when there are no errors, so Save is disabled until then.
    - `totals` is `checkTotals(...)` on the parsed values, live as the user types.
  - `withoutUnpricedItems(draft)`: drops rows with a blank amount. A typed but invalid amount stays, for the user to fix.
  - `groupWarnings(warnings)`: identical scan warnings shown once with a count, e.g. `… (×8)`.
- **`client/src/components/`:**
  - `DemoNotice`: the shared-demo notice on every view.
  - `Upload`:
    - Take photo (`capture="environment"`), Choose file, and drag and drop.
    - A client-side precheck of type and the 10 MB limit, using the server's wording, plus a HEIC hint.
    - A link to enter a receipt by hand.
  - `ReceiptForm`: the verify form, reused for editing in Task 9.
    - **Header fields:**
      - shop, date, currency (a text input with a datalist of common codes, uppercased), category and payment method;
      - item rows (name, quantity, each, amount, Remove), plus "Add item";
      - subtotal, tax and total.
    - **The highlighter stroke:** a field with a problem is marked, with its message below.
    - **"Remove the N rows with no amount":** appears when two or more rows have no amount.
    - **Totals banner:** match, mismatch or unknown.
    - **Hint:** shown when the total is blank (the receipt won't count towards spending totals).
    - **Save errors:**
      - 409 `IMAGE_IN_USE`: "This photo is already saved with another receipt."
      - A 400 whose message starts `imageId:`: "The scanned photo is no longer on the server…".
      - Both offer "Save without the photo", which clears `imageId`.
    - **Save bar:** sticky, with Save disabled while `input` is null.
- **`client/src/App.tsx`:**
  - Views: start → scanning (local preview, spinner, "5–15 s") → verify, or failed (Try again / Enter manually) → saved.
  - One object URL at a time: the previous one is revoked when another photo is chosen.
  - The verify view's "Compare with the photo" uses the server's copy (`api.imageUrl`).
- **`client/src/index.css`:** the design is a till slip on a desk.
  - Blue-black ink and a zigzag paper edge.
  - Yellow highlighter on fields that need attention.
  - Money in tabular figures.
  - Mobile-first, with one desktop media query that puts each item row on one line.
- **`server/test/receipt-form.test.ts`** (37 tests): the client has no test runner, so the client's pure form module is tested from the server's vitest. It imports only `shared/` code.

## Why: decisions and deviations
- **The form logic is a pure module tested from the server suite.** Adding a client test runner would mean a new dependency (Shang's OK needed). The module has no React or DOM imports, so the server's vitest runs it as is.
- **The plan's `<ReceiptForm initial={ReceiptInput}>` became `initial={ReceiptDraft}`.**
  - The form must hold what the user typed, such as `"abc"` or `"12."`, to show an error on it, and cents can't hold that.
  - `draftFromScan` and `emptyDraft` build the draft. `checkDraft` gives back a `ReceiptInput` only when it's valid.
- **Unpriced rows are removed, never zeroed.**
  - This follows the carried rule: rows without an amount must be deleted, or given one.
  - The live receipt had eight unpriced option lines (`**SKIP**`), so a one-tap remove was added to save eight separate Remove taps.
- **Item rows don't say "(optional)" on every field.** At 375 px the label wrapped to two lines and misaligned the row. The tip under the items says "Each row needs only an amount" instead, and the required Amount field shows "Required" when it's blank.
- **The mismatch banner says the difference once.** `checkTotals`' note already includes "(off by $X)", so the form's own "$X out" prefix was removed.

## Verification (run in this session; actual output)
- **Test-first:**
  - `receipt-form.test.ts` failed first: missing module, then 4 failing tests for the two helpers added after the browser run.
  - All 37 now pass.
- **Suite:** `npm test` → `Test Files 16 passed (16)`, `Tests 418 passed (418)`.
- **Type check:** `npm --prefix server run typecheck` → exit 0.
- **Build:** `npm run build` → client `tsc -b` + `vite build` OK; `smoke-dist: OK (...)`.
- **Lint:** `npm --prefix client run lint` (oxlint) → no warnings.
- **Browser, 375 × 812 (built-in browser, Vite dev + API dev server):**
  - **Manual entry:**
    - A fresh row shows "Required" with the highlighter, and Save is disabled.
    - Amount `abc` → "Enter an amount like 12.34", and Save stays disabled.
    - Amount 12.50 with total 13.00 → mismatch banner; total 12.50 → "Adds up".
  - **Save:**
    - With subtotal and tax blank, Save is enabled. The saved view shows the shop `<b>x</b>` as literal text.
    - `GET /api/receipts` shows the record with `subtotalCents`, `taxCents`, `date`, `paymentMethod`, `note` and `imageId` all `null`, and the item and total at `1250`.
  - **Currency:** cleared → highlighter plus "Choose the receipt's currency".
  - **Scan (one Gemini call, one real receipt from the gitignored `Receipts/`):**
    - The photo was fed to the real file input from localhost via Vite's `/@fs/`.
    - Scanning view → verify form: shop, date (23/11/2026), currency SGD, Dining, 23 rows.
    - The 8 identical warnings collapsed to one line `(×8)`.
    - "Remove the 8 rows with no amount" → 15 rows, and the banner reads "Adds up. Items $101.89 + tax $9.17 = receipt total $111.06".
    - Editing one amount from 13.00 to 14.00 → "Doesn't add up. … (off by $1.00)".
    - Save → the saved view, and the API record has 15 items with the edited item at `1400`, payment `MASTER` (no card digits) and the photo attached.
  - **Clean-up:** `POST /api/demo/reset` → 4 demo receipts; `uploads/` is empty. No real-receipt data is left on disk outside `Receipts/`.
  - **Desktop (1280 × 800):** each item row sits on one line.
  - **Console:** no errors.

## Known gaps / risks
- **The 409 `IMAGE_IN_USE` and `imageId:` save messages weren't triggered in the browser.** Doing so needs another Gemini scan plus a reset or a second save. They are checked in code only (`ReceiptForm.tsx`, the `photoProblem` branch); the server side is covered by Task 06's tests.
- **No component tests:** the React rendering is verified by hand in the browser, above. The logic behind it is unit-tested.
- **The date input is the browser's native picker.** Its display format follows the device locale; the stored value is always `YYYY-MM-DD`.
- **Very long receipts give a long form.** 23 rows was usable at 375 px, but there's no collapsing.

## Review focus (questions for Codex)
1. Can `checkDraft` ever return a non-null `input` that the server's `receiptInputSchema` rejects, or reject something the server would accept?
2. Is anything lost or changed between the scan result and the saved receipt when the user edits nothing (`draftFromScan` → `checkDraft`)?
3. Are the 409 and `imageId:` error paths in `ReceiptForm` right, including "Save without the photo"?
4. Does `api.ts` map every failure (non-JSON body, network error) to `ApiFailure` without leaking internals?

## Files to review
- `client/src/lib/receiptForm.ts`, `client/src/lib/api.ts`
- `client/src/components/ReceiptForm.tsx`, `client/src/components/Upload.tsx`, `client/src/components/DemoNotice.tsx`
- `client/src/App.tsx`, `client/src/index.css`
- `server/test/receipt-form.test.ts`
