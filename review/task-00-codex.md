# Task 00 — Codex review

**Date:** 2 Dec 2026. **Scope:** planning only, before M0.

Read every file listed in `task-00-summary.md`, plus `AGENTS.md`. References below use current repository line numbers; `plan` means `docs/superpowers/plans/2026-12-02-receiptlens.md`.

## Ranked findings

### Blocker

None for starting the M0 skeleton. These are specification findings, not demonstrated application defects.

### Should fix

**S1 — Image identifiers have incompatible contracts.** `plan:147`, `plan:168–170`.

Task 4 saves `<uuid>.<ext>` and tests that `imageId` matches a filename. Task 6 accepts only a 36-character UUID and checks that its file exists. A scan result containing the filename will fail receipt validation; a bare UUID needs an unspecified extension lookup. **Fix before Task 4:** choose one contract across scan, receipt validation, image serving, and deletion. For example, use the generated filename as an opaque ID with a strict UUID-plus-allowed-extension validator. Add a scan → create receipt → fetch image → delete integration test. Do not use the supplied upload filename.

**S2 — Totals rules omit printed adjustments and can show a misleading difference.** `plan:105`, `plan:124–126`.

The schema has no explicit service-charge/discount/rounding policy. For food `10000`, service charge `1000`, GST `990`, and total `11990`, extracting only food as an item yields a false mismatch of `1000`. A printed discount or cash-rounding adjustment has the same problem unless included exactly once. The subtotal match branch is also redundant with `itemsSum + tax === total`; it adds no adjustment support. Finally, mismatch subtraction always adds tax, despite also supporting tax-inclusive items. **Fix before Tasks 2–3:** explicitly represent printed adjustments as signed line items using the existing schema, exclude duplicate summary/tax lines, and specify the comparison basis used in the note and difference. Do not infer an adjustment to force a match or introduce an unexplained tolerance. Test service charge, discount, cash rounding, both GST modes, empty items, and contradictory subtotals. A new adjustment field would require Shang's approval. The service-charge and rounding cases are supported by [IRAS guidance](https://www.iras.gov.sg/taxes/goods-services-tax-%28gst%29/specific-business-sectors/hotel-and-food-beverage).

**S3 — Nullable extraction conflicts with universal required money inputs.** `plan:101`, `plan:126`, `plan:192`.

Every empty money input produces `Required`, and Save is disabled for any invalid field. Many legitimate receipts omit unit prices, subtotal, or tax. Applying that parser to all fields forces users to invent missing amounts before saving. **Fix before Tasks 2/8:** define required versus nullable fields explicitly. Preserve blank optional amounts as `null`; reject malformed non-empty values. State how an unknown total affects saving and statistics instead of silently treating it as zero. Add form acceptance cases for missing tax/subtotal/unit price and for malformed input. Preserve the existing `parseMoneyInput` contract if useful by handling optional blanks at the form boundary.

**S4 — AI failure and injection tests stop before the important boundaries.** `plan:117`, `plan:128–139`, `plan:149`.

Task 3 tests only normalization; Task 4 injects an already-failed scanner. Neither proves that actual SDK output is parsed safely, timeouts abort, fallback is selective, or truncated/empty responses become the promised error. Ignoring an extra `category` key also does not test an image instruction that changes an allowed field such as `total`. **Fix in the Task 3 plan:** inject/mock the SDK transport and test malformed/truncated/empty output, 429, unavailable/not-found fallback, timeout cancellation, and both-model failure without network calls. Add a fictional adversarial receipt to the manual AI evaluation and record actual behavior. Keep model output as untrusted data, use no execution/tools, render fields as text, and require user confirmation. Do not claim the prompt guarantees truthful extraction.

**S5 — Submission instructions omit explicit credits and team checks.** `plan:222–225`; build brief `:16`, `:57–64`.

Task 11 covers the stack and AI assistance, but does not explicitly require datasets/source credits, open-source components/licenses, or the solo entrant's name and role. The referenced Devpost draft outline also omits those details. **Fix before Task 11:** add these checklist entries, identify fictional seed data and authorized evaluation images, and base pre-existing/new-work dates on actual work rather than the planned 3–6 Dec window. These requirements follow the [submission checklist](https://ai-openbuild.devpost.com/) and [project rules](https://ai-openbuild.devpost.com/rules).

### Nice to have

**N1 — Correct the stated reason for omitting sampling parameters.** `plan:30`, `CLAUDE.md:53`, `review/task-00-summary.md:25`.

The current [Google migration documentation](https://aistudio.google.com/docs/whats-new-gemini-3.6#api-changes-and-parameter-updates) says sampling parameters are deprecated and ignored for these models, with errors in future generations; prefilled final model turns are rejected. Keep the omission, but correct the blanket claim that all listed parameters are rejected now.

**N2 — Make agreed overrides take precedence over the older brief.** `CLAUDE.md:9–14`.

The ordered sources put the brief above the plan, although the brief specifies two Render services and the agreed plan specifies one. This can reintroduce an explicitly rejected deployment shape. State that latest Shang instructions and recorded agreed overrides govern conflicts. Also update the stale claim that no Git repository exists: `.git` exists, although there are no commits yet.

## Review focus answers

1. **Change before M0?** No stack or storage change is necessary. Correct guidance precedence (N2) now; settle S1–S4 before their affected tasks. The shared-demo notice and ephemeral-storage decision are explicit accepted trade-offs. IP limits are a partial quota guard, not a spending ceiling; validate actual proxy behavior during deployment. Abandoned-image cleanup remains a bounded-demo limitation, not something guaranteed by an eventual sleep.

2. **Singapore totals?** Inclusive/exclusive GST matching is a useful start, but incomplete without S2. Use printed signed adjustments and explicit reconciliation notes. Do not calculate or invent missing taxes, discounts, or rounding amounts.

3. **Injection/unreadable receipts?** The system instruction, schema validation, unreadable error, and manual-entry fallback meet the intended design direction. They do not establish robustness yet. S4 supplies missing evidence. Partially legible receipts should retain `null` values and warnings; handwriting alone should not imply failure if it is legible. No prompt can guarantee the model will ignore every instruction embedded in an image.

4. **Missing brief/Devpost requirements?** All eight requested product features map to tasks. Add S5. The published deadline converts to **11 Dec 2026, 12:45 SGT**, consistent with the brief. The event also limits eligibility to qualifying students of legal age in permitted locations; eligibility is not established by these files. No additional product feature is required by the reviewed rules. [Event details](https://ai-openbuild.devpost.com/), [rules](https://ai-openbuild.devpost.com/rules).

5. **Second opinions:** answered individually below.

## Second-opinion answers

**(a) JSON vs SQLite:** Keep JSON for this single-process shared demo, with serialized read-modify-write operations and atomic replacement. SQLite would not solve ephemeral storage on Render free. Test queue recovery after a failed write and reset/create races during Task 6. Reconsider storage only if persistence or multiple instances become requirements. [Render limitations](https://render.com/docs/free).

**(b) Gemini vs Tesseract:** Keep Gemini as an engineering judgment for build speed and direct structured extraction. Tesseract would still need receipt-layout and field parsing. Accuracy superiority and actual cost are unproven until Task 5; record corrections and latency, and verify account quota without exposing credentials. Both planned model IDs are documented, including the previously unverified [3.1 fallback](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite); the primary supports [image input and structured output](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite). Model existence does not prove account access.

**(c) Technical Execution risk:** Incorrect money reconciliation, an unreliable scan-to-save contract, and weak evidence for AI failures matter more than replacing the demo store. Shared mutable data, cold starts, and resets can interrupt judging; disclose them and rehearse the complete deployed flow. No numeric score is defensible before implementation.

**(d) MVP scope:** Appropriate but already tight for three build days. Prioritize scan → correct → save → dashboard and failure evidence. If time remains, add CSV export so users can retain data before resets; pay for it by deferring decorative UI polish, not validation, tests, or required submission material. Budget alerts can wait.

## Verification and limitations

Reviewed all listed documents and compared planned interfaces and acceptance cases. Checked official Devpost, Google, Render, and IRAS sources on 2 Dec 2026. No application source, package scripts, or executable tests exist; no tests, builds, scans, account access, or live deployment were verified. Totals examples above are specification counterexamples, not executed test results. No secrets were requested or accessed. Only this review file was written; existing files were preserved.

**SHIP — Task 00 planning only; proceed to the M0 skeleton after the required response, resolving S1–S4 before their affected implementation tasks and S5 before submission.**
