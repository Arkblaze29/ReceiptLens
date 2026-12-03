# Task 05 — Codex second-round review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `88c05022bac36510948096fcd0fbcc83450d0c0d` on `main`, compared with `1b17609`, with the full Task 05 increment since `0a375b9` considered where relevant. Working tree was clean at review start. Read the protocol, brief, round-1 report, response and committed changes/tests. No Gemini calls were made.

## Ranked findings

**Blocker:** none.

### S4 — Should fix: payment-mask regex can block the server on a short digit-free string

**Location:** `server/src/lib/gemini.ts:263` (called at line 393).

The repeated mask prefix `(?:[*•#xX]{2,}[\s-]*)*` has nested repetitions followed by a mandatory decimal digit. A string with many mask characters and no following digit has exponentially many possible partitions to backtrack through. The payment method is untrusted model text, and `text(...)` caps it only **after** this regex has run. Even capping it to 200 before sanitization would not resolve the demonstrated case.

Independently timed the compiled normalizer in isolated Node processes: 20 consecutive `X` characters took about 2 ms in normalization, 28 took 9 ms, and 36 took 308 ms. A separate process normalizing `payment_method: "VISA " + "X".repeat(48)` did not finish within a 3-second deadline and was terminated by the probe. All other receipt fields were small fictional data; no network or SDK call was involved. This is a 53-character payment string, not a huge upload. Because normalization runs synchronously in Express after the scanner resolves, a sufficiently long mask can block health checks and other requests; the scanner's transport timeout does not interrupt it.

**Concrete fix:** replace the nested repetition with a sanitizer that has predictable linear work, for example separate passes for recognized masks, Unicode decimal digits and whitespace. Preserve the type-only decision and existing expected payment brands/masking cases. Do not fix this only by adding another character cap or extending the scanner timeout. Add a regression for a long digit-free mask run, plus mask runs followed by Unicode digits, that verifies completion in an isolated process/worker with a bounded deadline; keep the existing correctness tests. This is a newly found issue in Task 05's retained sanitizer, not a reopening of the resolved Unicode-removal finding.

**Nice to have:** none separately raised.

## Per-ID resolution

| ID | Status | Verified evidence |
|---|---|---|
| S1 | **RESOLVED** | `SUMMARY_LINES` uses complete label patterns, while prefix-only matches with equal amounts are retained and warned (`gemini.ts:267–286,381–390`). The original `Total Gym pass`, `Subtotal workbook` and `Tax-free voucher` cases retain their structured item/price. The single-item pass still reconciles. Positive whole-label drops retain the live GST case and support the documented rate/currency qualifiers. |
| S2 | **RESOLVED** | The sanitizer uses `\p{Nd}` with Unicode/global flags for both the initial and subsequent digits. The new full-width, Arabic-Indic, mixed-script and digits-only tests pass. An independent probe enumerated all Unicode decimal digits recognized by the current Node runtime, combined them into a synthetic `VISA` payment method, and confirmed the output was exactly `VISA`. S4 concerns runtime complexity rather than a surviving digit. |
| S3 | **RESOLVED** | `AFTER_SUBTOTAL` is anchored at both ends (`shared/totals.ts:15–16`). The workbook/waiver-card/ruler cases now keep `subtotalMatches: false` and the warning, while the main total continues to match. Existing live labels and the added dotted/bracketed/cash-rounding forms still qualify. The trailing-only restriction and exact BigInt arithmetic are unchanged. |

## Review focus and regression assessment

- **Summary labels:** whole-label drops still require equality with the corresponding non-null printed amount. Prefix-only matches preserve data and add the requested check warning. Independent probes confirmed the original false-deletion cases and representative positive labels (`GST 9% (Inclusive)`, `GST @ 9%`, `9% GST`, `SUBTTL`, `Sub-Total`, `TOTAL (SGD)`, `Total S$`). No further correctness regression found in those paths.
- **Subtotal adjustments:** independent probes confirmed real adjustment labels still suppress the former false alarm, while ordinary product descriptions do not. This remains an informational subtotal heuristic, not a change to receipt-total reconciliation.
- **Payment privacy:** Unicode decimal-digit removal is correct for the tested domain; retaining unrecognized digit-free mask symbols remains the previously noted non-sensitive display limitation. Shang's decision to remove digits from payment methods is accepted. S4 must be fixed while preserving that behavior.
- **Other Task 05 changes:** date-prompt reinforcement, Dining suggestions, 422 punctuation and the evaluation/fictional fixtures are unchanged by this fix, apart from the softened Dining comment and three bug-fix notes. The prior artifact privacy audit is not contradicted by the new notes, which contain synthetic examples. The recorded guessed-date and promo-line limitations remain open and honestly disclosed; no new live accuracy claim was verified here.

## Second-opinion answers

**(a) Storage:** retain the agreed JSON demo store and disclosed ephemeral/shared-demo limitations; S4 requires a local sanitizer fix, not a store change.

**(b) Extraction:** retain Gemini and its injected boundary; the recorded small live evaluation remains sample evidence, not a general accuracy/cost guarantee.

**(c) Technical Execution risk:** S1–S3 are closed, but synchronous backtracking on model output is a new availability concern. Fix S4 before connecting the rest of the app.

**(d) MVP scope:** keep the agreed scope and correction UX priority; CSV remains optional after core verification, funded by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 10 files, 293 tests |
| `npm run build` | PASS: client/server build and stock-Node shared/Gemini/app/upload smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module correctness probes | PASS: S1 retain/warn and positive label drops, Unicode decimal-digit removal, S3 products versus adjustment labels |
| Isolated sanitizer performance probes | Reproduced S4: 48 digit-free mask characters exceeded the 3-second child-process deadline |
| `git diff --check 0a375b9 HEAD` | PASS |

No Gemini or external network calls, real-server entry-point execution, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Performance probes ran in child processes with bounded timeouts. Builds regenerated ignored artifacts. Only this report was authored under `review/`.

**FIX FIRST — S1/S2/S3 are resolved at `88c0502`; fix new S4 (payment-sanitizer backtracking), then commit the fix/response for re-review before Task 06.**
