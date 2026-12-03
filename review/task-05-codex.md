# Task 05 — Codex review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `1b176098844650196c92d7bc67c610d45a99c47b` on `main`, compared with `0a375b9`. Working tree was clean at review start. Read the protocol, brief, earlier Task 00–04 responses/decisions, Task 05 summary, listed files and committed increment. No Gemini calls were made.

## Ranked findings

**Blocker:** none.

### S1 — Should fix: prefix matches delete genuine purchased items

**Location:** `server/src/lib/gemini.ts:267–271,365–369`.

`REPEATED_LINES` matches the beginning of a name, not a complete summary label. Equality with the corresponding amount does not prove duplication: on a single-item receipt, the genuine item necessarily equals the total. Independently passed a `Total Gym pass` costing 100.00 with subtotal/total 100.00. Normalization removed the only item and changed a valid reconciliation into `unknown`, with `No line items to check.` The same problem applies to `Subtotal workbook` and to `Tax-free voucher` when its price equals the printed tax. A warning is insufficient: the item and its structured price have already been deleted, and the warning incorrectly asserts that it was a duplicate. This also contradicts the summary's claim that a genuine `Tax-free voucher` is protected by the amount check.

**Concrete fix:** only drop names that match an entire recognized summary-label grammar, allowing the actual observed variants such as `SUBTTL`, `Sub-Total`, `GST 9% (Inclusive)`, `TOTAL` and currency/percentage qualifiers. Preserve names with unrelated product words after those labels. If classification is ambiguous, retain the item and warn rather than deleting it. Add regressions retaining `Total Gym pass`, `Subtotal workbook` and a real `Tax-free voucher` even when their amounts coincide with summary fields; keep the existing positive duplicate-GST tests.

### S2 — Should fix: Unicode card digits survive the privacy filter

**Location:** `server/src/lib/gemini.ts:261–265,372`.

The filter uses JavaScript `\d`, which only removes ASCII digits. The accepted string boundary permits other decimal digits. Independently reproduced synthetic inputs `VISA １２３４` and `MASTER ١٢٣٤`: both payment methods were returned unchanged, including every digit. These are full-width and Arabic-Indic decimal digits, so the implementation does not yet meet Shang's decision to retain no card digits. This is a demonstrated normalization gap, not a claim that the committed evaluation files contain a real card number.

**Concrete fix:** enforce a final Unicode-aware no-decimal-digits invariant, for example using `\p{Decimal_Number}` with Unicode mode, while retaining mask cleanup, whitespace normalization and the payment-type text. Normalize compatibility forms where useful. Add full-width, Arabic-Indic and mixed-script/masked cases, asserting that the result contains no Unicode decimal digit and becomes null when no payment type remains. ASCII separator/mask variations should remain covered. No additional dependency is needed.

### S3 — Should fix: ordinary product names can suppress a genuine subtotal warning

**Location:** `shared/totals.ts:13,46–53`.

`AFTER_SUBTOTAL` searches anywhere in a trailing item's name. Thus an ordinary product containing `rounding` is treated as a post-subtotal adjustment. Independently checked `Stationery` at 1000 cents followed by `Rounding decimals workbook` at 500 cents, with printed subtotal 1000 and total 1500: the result incorrectly reports `subtotalMatches: true` and omits the subtotal discrepancy. The real merchandise sum is 1500; the printed subtotal is wrong. The new rule hides that error. The main `status` still correctly matches the total; this finding concerns the informational subtotal check, not a changed receipt-total calculation.

**Concrete fix:** keep the trailing-only rule but recognize complete adjustment labels, allowing known forms such as `SVC CHG 10%`, `10% Service Charge`, `Service charge` and `Rounding`; do not classify an arbitrary product description by a contained keyword. Add a regression that the workbook example retains `subtotalMatches: false` and its warning, while the observed service-charge/rounding cases still pass. Ambiguous names should preserve the conservative mismatch indication.

**Nice to have:** none separately raised.

## Review focus answers

1. **Repeated lines:** yes, genuine items can be dropped; S1 demonstrates why a warning does not adequately protect the original extraction. The name-plus-equal-amount idea helps with observed duplicate summary lines, but the current name matching is too broad.

2. **Trailing adjustments/subtotal:** the trailing-only restriction is preferable to excluding every matching line anywhere, and the new arithmetic remains exact BigInt arithmetic. It changes only `subtotalMatches` and its note, preserving the main match/mismatch basis and difference. It can nevertheless turn a real subtotal discrepancy into a claimed match through label misclassification; S3 demonstrates that case. Keep the observed service-charge accommodation with stricter labels.

3. **Dining keywords:** `restaurant` in a supplier name can suggest Dining; independently confirmed that behavior with a fictional restaurant-equipment supplier. This is an editable category suggestion, not a money transformation, and the existing whole-word/merchant-first policy remains intact. The new restaurant, bistro and service-charge signals are reasonable for the observed sample. The comment that a service charge necessarily means dine-in is stronger than the heuristic supports; no required category redesign is raised.

4. **Evaluation honesty:** `NOTES.md:34–68` distinguishes initial scans from re-scans, records latency/model and observed successes/failures, explicitly leaves the guessed day unresolved, and limits injection resistance to the tested fictional example. Receipt B remains visibly wrong/unknown rather than being claimed fixed. “Totals were right” is understood here as correctly extracted printed totals, not successful reconciliation on every receipt. These are Claude/Shang's recorded observations; I did not independently rerun the live calls or compare private receipts/raw outputs. The sample does not establish general accuracy, cost or quota behavior. The visible guessed-date limitation needs the planned Task 8 user verification and is not re-raised as a server-side defect.

5. **Payment method:** ASCII digits are removed even with separators not listed in the regex, since individual digits still match. Some unrecognized masks/separators remain (`VISA 1234/5678` → `VISA /`, `AMEX ○○○○ 1234` → `AMEX ○○○○`), but no ASCII card digits survive those examples. The Unicode gap is S2. Removing digits from non-card payment identifiers is the explicitly accepted type-only policy; this review does not ask to restore them.

## Other changed behavior

The system instruction includes the cut-off-date null rule, reinforces tax-versus-service-charge separation, and requests payment type with no card digits. The offline transport test checks those instructions in the actual SDK request assembled with injected fetch. Prompt presence does not prove model compliance; the evaluation correctly records that the date instruction failed live.

The 422 change strips trailing full stops/whitespace from the issue before appending sentence punctuation. The committed route regression passes. No change was made to unreadable status, fixed ScanError mappings, upload validation, rate-limit ordering or image-write ownership/cleanup. Nullable currency behavior and its future save/picker requirements remain accepted.

## Privacy check: NOTES.md and docs/eval

- Read all of `NOTES.md` and both HTML sources; visually inspected both committed PNGs. Found no personal receipt image, real card digits, customer/staff identity, phone number or bill identifier in those materials. The adversarial fixture explicitly uses fictional merchant/address/phone/receipt values; the blurred fixture's source is also fictional.
- Inspected PNG chunk types: both contain only `IHDR`, image-data `IDAT` chunks and `IEND`, with no ancillary text/metadata chunks carrying hidden names or paths.
- Git lists only the four fictional HTML/PNG files under `docs/eval` and no tracked files under `Receipts/` or `uploads/`. Confirmed both private-data directories are ignored. Did not open the private receipts or environment files.
- This is a check of the requested committed artifacts, not independent proof of what every live response contained or that every local scratch copy was deleted. S2 concerns possible future extraction output, not an observed personal-data disclosure in these artifacts.

## Second-opinion answers

**(a) Storage:** keep the agreed JSON demo store and disclosed ephemeral/shared-demo limitations; this increment does not justify a store change.

**(b) Extraction:** the recorded live calls now provide sample evidence that the schema/model path works and expose concrete vision failures; keep Gemini, while avoiding broader accuracy/cost claims from this small evaluation.

**(c) Technical Execution risk:** the evaluation's admitted date/promo failures are useful evidence; deterministic postprocessing must not delete real merchandise, hide subtotal errors, or retain card digits (S1–S3). Fix those without a stack change.

**(d) MVP scope:** keep the agreed MVP and prioritize verification/correction UX; CSV remains optional after core work, funded by trimming decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 10 files, 271 tests |
| `npm run build` | PASS: client/server build and stock-Node shared/Gemini/app/upload smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent Node stdin probes against compiled modules | Reproduced S1/S2/S3; checked ASCII payment separators/masks, supplier category behavior and PNG chunk inventory |
| `git diff --check HEAD^ HEAD` | PASS |

No Gemini or external network calls, real-server entry-point execution, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Builds regenerated ignored artifacts. Only this report was authored under `review/`.

**FIX FIRST — address S1 (genuine-item deletion), S2 (Unicode card digits) and S3 (false subtotal match), then commit the fixes/response for re-review before Task 06.**
