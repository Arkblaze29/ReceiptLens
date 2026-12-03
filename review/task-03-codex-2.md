# Task 03 — Codex second-round review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `06b1382746f3ab23466b27431d3f6a2e9d70f1b6` on `main`, compared with `bec832a`. Working tree was clean at review start. Read the protocol, brief, round-1 review and response, and reviewed the committed fix, tests, shared callers, and recorded decision. The response's uncommitted wording is historical; the fix is committed.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Per-ID resolution

**S1 — RESOLVED under Shang's chosen fix.** `normaliseCurrency` (`server/src/lib/gemini.ts:268–291`) preserves three-letter codes after trimming/uppercasing, maps `RM` to `MYR` and `S$`/`SG$` to `SGD`, and returns null with a capped warning for other nonempty strings. An unclear currency no longer becomes SGD or fails the entire scan. The recorded decision to let the user pick is accepted; no rejection behavior is requested.

## Requested checks

### Present and unclear currencies

The original `RM12.00` reproduction now yields `currency: "MYR"`, 1200 cents, the non-SGD warning, and a note containing `MYR 12.00` without `$`. Alias matching handles case and surrounding whitespace. Explicit SGD codes/aliases correctly yield SGD; present foreign or unclear values are not defaulted to SGD. Three-letter codes remain preserved, as recorded in the accepted decision.

Unclear strings including `$`, `US$`, `RM$`, `Ringgit`, `€`, `12`, `SGD/MYR`, `S` and `SGDX` yield null plus `Currency unclear (...) — choose it before saving`. Other extracted fields and cents remain intact, and an otherwise readable scan stays readable. Independent probes also checked inherited-property-like strings (`constructor`, `__proto__`); the Map does not misidentify them as aliases. The warning includes at most 20 characters of the unclear currency, and the change adds no logging.

### Missing or blank currency

Omitted/undefined, null, empty, and whitespace-only values still yield SGD with `Currency not shown — assumed SGD`. This preserves the agreed missing-currency default and keeps it distinct from a present unclear value.

### Nullable shared types and display

`Extraction.currency` is explicitly `string | null` (`shared/types.ts:44`). `formatCents` accepts null and emits a bare amount, preserving sign/grouping (`shared/money.ts:57–63`). `checkTotals` accepts and passes null through to formatting (`shared/totals.ts:24,54`); the default parameter only supplies SGD for an omitted/undefined argument, not explicit null.

Independent compiled-module probes exercised all four formatted totals branches (items match, items-plus-tax match, mismatch without tax, mismatch with tax) with null currency. Notes contained no `$`, `SGD` or `null`; all numeric/status metadata matched the same calls with SGD. Negative, zero and default-SGD formatting also passed. Existing MYR match/mismatch tests still pass. No money parsing or arithmetic change was introduced.

The production build passes the client's `tsc -b` with `shared/` included and builds the client/server successfully. This proves compatibility with the current client scaffold, which only consumes the health API; it does not prove future scan-form handling. As already recorded, Task 6 must require a currency when saving, and Task 8 must highlight a null currency, let the user choose, and block Save until chosen. Those implementations are outside Task 03 and are not claimed complete.

### Scanner and other regressions

The transport, prompt, scanner fallback/deadline logic, amount normalization, and log statements are unchanged by this fix. Two newly committed regressions verify that an abort-listener rejection with `AbortError` or HTTP status 503 produces `AI_TIMEOUT`; the 503 case asserts no fallback. Both pass along with the existing fallback, timeout, output-parsing, and sensitive-log-marker tests. No new regression found in the reviewed increment.

## Second-opinion answers

**(a) Storage:** keep the accepted JSON demo store and disclosed ephemeral/shared-demo limitations; this fix introduces no storage concern.

**(b) Extraction:** keep Gemini and the injected transport; accuracy, live schema acceptance, account access, cost and quota remain unverified until Task 5.

**(c) Technical Execution risk:** S1 is resolved; carry the explicit currency-selection/save-validation requirements into Tasks 6/8 and gather real receipt/failure evidence in Task 5. No architecture change is warranted by this increment.

**(d) MVP scope:** keep the agreed MVP; CSV remains optional after core verification, paid for by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 8 files, 181 tests |
| `npm run build` | PASS: client type-check/build, server compilation, stock-Node shared/Gemini smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent Node stdin probes against compiled modules | PASS: aliases, unknown/missing currencies, MYR warning/notes, four null-currency totals branches, negative/zero/default formatting, unchanged amounts/metadata |
| `git diff --check bec832a HEAD` | PASS |

No Gemini or external network calls, credential/environment-file reads, installations, application edits, staging, commits or pushes were performed. Builds regenerated ignored artifacts. Only this report was authored under `review/`. Live Gemini behavior and the future currency-picker/save flow remain unverified.

**SHIP — Task 03 S1 is resolved at `06b1382`; no new required fixes. Task 04 may start.**
