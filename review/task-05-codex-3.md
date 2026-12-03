# Task 05 — Codex third-round review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `479c6729ccaa6e64a10fccbc4c61dd830d8ac1af` on `main`, compared with `88c0502`. Working tree was clean at review start. Read the protocol, brief, both earlier Task 05 reviews/responses, and the committed source, performance test and notes change. No Gemini calls were made.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Per-ID resolution

### S4 — RESOLVED: predictable sanitizer work and bounded regression test

`stripCardDigits` (`server/src/lib/gemini.ts:256–277`) splits on whitespace, removes Unicode decimal digits from each word, identifies digit/mask-only remnants, and joins retained words. Its regular expressions use single character classes, a fixed two-character match, or a single whitespace repetition. None contains the former nested repetition. Each word is scanned a bounded number of times; total work and temporary storage are linear in input length. The digit predicate is non-global; the global replacement removes every decimal digit without carrying a search position between calls.

Independent compiled-module probes confirmed the original 48-X case returns `VISA` promptly, and approximately 100,000-character mask/group/digit inputs returned the expected `VISA`/`AMEX` in about 0.15–3.4 ms on this run. These measurements support the source analysis; they are environment-specific observations rather than a universal latency promise.

`server/test/payment-perf.test.ts` exercises the real source normalizer in an isolated Node process using the installed tsx loader. It supplies eight cases covering the original digit-free mask, long repeated/mixed masks, dashes, full-width/Arabic-Indic digits, spaced groups and a masks/digits-only input. It requires the expected type-only/null outputs and less than 250 ms per normalization, excluding child startup. The entire child has a 15-second timeout; signal/status assertions fail if it is killed. Thus catastrophic synchronous work is bounded outside the Vitest process rather than relying on an in-process timer to interrupt it.

**Independent negative control:** without editing repository source, ran the prior backtracking expression in a separate child on the test's first fixture (`VISA ` plus 48 X's), using the deadline read from the committed test. The child exceeded 15 seconds and returned `ETIMEDOUT`/`SIGTERM`. That signal would fail the test's `res.signal === null` assertion. The actual committed performance test passed in the fresh full-suite run. This confirms the failure mechanism; it is not a claim that a source-mutated Vitest run was performed during this review.

### S1–S3 — remain RESOLVED

| ID | Verification |
|---|---|
| S1 | Whole-label summary matching and prefix-only keep-and-warn logic are unchanged. Existing regressions pass; independent probes retained `Total Gym pass`, `Subtotal workbook` and `Tax-free voucher`, kept the warning and reconciled the amounts. Positive summary-label tests still pass. |
| S2 | `\p{Nd}` removal remains in the per-word replacement. Full-width, Arabic-Indic and mixed-script tests pass unchanged. Independently enumerated all decimal digits recognized by the running Node runtime: `VISA` plus those digits produced exactly `VISA`, and digits alone produced null. Existing ASCII brands, masked cards, contactless text, NETS and `VISA / MASTER` outputs also passed. |
| S3 | Complete adjustment-label matching, trailing-only exclusion and exact arithmetic are unchanged. Existing regressions pass; independently confirmed the workbook subtotal discrepancy remains visible while `SVC CHG 10%` still permits the observed subtotal interpretation. |

## Regression assessment and remaining limits

No new regression found in the reviewed increment. Removing a standalone digit-free mask word (`VISA ****` → `VISA`) is consistent with the accepted type-only payment policy. Unrecognized digit-free symbols remain the already documented display limitation. No restoration of card digits or change to Shang's currency decision is requested.

The summary/date guards, Dining suggestions, 422 punctuation, scan HTTP contract and prior upload protections are unchanged. The new NOTES entry contains technical/synthetic examples and does not add private receipt material; the fictional evaluation fixtures are unchanged. The recorded guessed-date/promo-line failures and the need for Task 8 verification remain disclosed, and Task 10 proxy verification remains outstanding. These are not new findings or grounds to reopen accepted decisions. No live scans were repeated, so this review makes no new model-accuracy claim.

## Second-opinion answers

**(a) Storage:** retain the agreed JSON demo store and disclosed ephemeral/shared-demo limitations; this fix needs no storage change.

**(b) Extraction:** retain Gemini and its injected boundary; the recorded evaluation remains limited sample evidence, with no new live accuracy/cost verification here.

**(c) Technical Execution risk:** S1–S4 are resolved; prioritize the planned correction/save flow and deployment/proxy checks rather than changing architecture.

**(d) MVP scope:** keep the agreed MVP and correction UX priority; CSV remains optional after core verification, funded by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 11 files, 294 tests, including the isolated performance test |
| `npm run build` | PASS: client/server build and stock-Node shared/Gemini/app/upload smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module probes | PASS: type-only payment behavior, Unicode decimal digits, original/long mask inputs and S1/S3 counterexamples |
| Prior-regex negative control | Timed out at the committed test's 15-second deadline, with `SIGTERM`; the test's signal assertion would fail |
| `git diff --check 88c0502 HEAD` | PASS |

No Gemini or external network calls, real-server entry-point execution, credential/environment-file reads, installations, application edits, staging, commits, pushes or deployments were performed. Negative-control work ran in a child process with a hard timeout. Builds regenerated ignored artifacts. Only this report was authored under `review/`.

**SHIP — Task 05 S1–S4 are resolved at `479c672`; no new required fixes. Task 06 may start.**
