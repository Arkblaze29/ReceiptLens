# Task 03 — Codex review

**Date:** 3 Dec 2026 (Asia/Singapore). **Committed state:** `bec832a45cbd6961f8d47fbf2a52cc72668ba16c` on `main`, compared with `2619cc9`. Working tree was clean at review start. Read the protocol, Codex brief, Task 00–02 responses (all rounds), Task 03 summary, listed implementation/tests, and the committed increment. The summary's “nothing … committed yet” wording is historical; this review covers the committed task.

## Ranked findings

**Blocker:** none.

### S1 — Should fix: do not relabel a present foreign currency as SGD

**Location:** `server/src/lib/gemini.ts:297–302` (especially line 300).

A nonempty currency that is not three letters is replaced with `SGD`. This includes the familiar foreign notation `RM`, which the money parser explicitly accepts. Independently reproduced with `currency: "RM"`, one item priced `"RM12.00"`, and receipt total `"RM12.00"`: the result is `currency: "SGD"`, `totalCents: 1200`, and `Items add up to the receipt total of $12.00.` The only warning is `Currency not recognised — assumed SGD`; the non-SGD warning is lost. Unlike a missing currency, this input supplies evidence of a foreign currency. Under the planned Task 7 filter, accepting that extraction unchanged would include it in SGD spending instead of excluding it. The future stats implementation is not claimed to exist today.

**Concrete fix:** keep the agreed SGD default for missing/blank currency, normalize explicitly recognized aliases (`RM` → `MYR`, and recognized SGD notation → `SGD`), and reject other malformed nonempty currency values with `ScanError("AI_BAD_OUTPUT")` rather than assigning SGD. A conservative alternative is to reject every malformed nonempty value, including `RM`, for retry/manual correction. No currency conversion or new dependency is needed. Add regressions proving `RM` cannot produce an SGD extraction, normalized MYR keeps the non-SGD warning and MYR totals notes, unknown malformed currency is rejected, and missing currency still defaults with its warning.

**Nice to have:** none separately raised.

## Review focus answers

1. **Error mapping and fallback:** correct for the agreed policy. Only a primary numeric HTTP status 404/503 triggers one fallback (`gemini.ts:195–203`). Primary 429 maps to `RATE_LIMITED` without fallback; fallback 429 also maps to `RATE_LIMITED`; other failures map to fixed `AI_UNAVAILABLE` messages. Keep primary 500 without fallback: expanding this would change the accepted policy. The real SDK's injected-fetch tests confirm numeric status propagation and one fetch per failed transport call; inspected the installed SDK's `apiCall` implementation, which retries only when retry options are supplied.

2. **Timeout, abort race, cleanup:** the rejection paths are sound. One deadline/controller spans both attempts. `abort()` synchronously marks the signal before abort listeners run; even if an abort listener rejects the transport before the deadline rejection wins the race, `call` checks `signal.aborted` and returns `AI_TIMEOUT` (`:173–188`). `finally` clears the timer on success and failure. Race handlers observe a transport rejection that arrives after timeout; the explicit deadline catch also observes its rejection. Independent offline probes passed for synchronous `AbortError` on abort, status 503 on abort (no fallback), fallback abort, late rejection after timeout with no unhandled rejection, and the real SDK with an injected fetch that rejects on abort. Existing tests additionally cover a generator that ignores cancellation. No timer-leak path was found by inspection. The committed tests do not themselves pin the synchronous abort-rejection race; keeping those probes as regressions would strengthen coverage. Real network cancellation remains unverified.

3. **Normalization and invented amounts:** no missing/unreadable monetary value was found becoming zero. `toCents` returns null for missing, blank, malformed, unsupported notation, and excessive precision; extraction preserves those nulls and adds the appropriate warnings. Explicit `0`, `"0"`, and `"0.00"` remain zero. There is no multiplication of quantity by unit price or derivation of missing totals. Wrong structural types produce `AI_BAD_OUTPUT`; unreadable individual values can be corrected as nulls. That split is appropriate. S1 is a separate unit-labeling problem: the cents remain unchanged but the currency can be invented despite a present foreign indication. Missing-currency SGD default remains an accepted exception. The all-empty unreadable detection, real-date validation, future-date warning, unknown-key stripping, and payment-method card masking are present.

4. **Optional injected fetch:** acceptable. It is a small, backward-compatible test seam and lets tests exercise actual SDK request construction, status handling, and signal propagation without a network. It adds no dependency or architecture change.

5. **System prompt:** covers the plan's list: receipt text as data, no guessing/calculating missing values, exact printed amount strings, day-first dates, ISO currency without conversion, signed adjustments, exclusion of subtotal/tax/total from items, card-number restriction, and the distinction between wholly unreadable and partly legible/handwritten receipts. No missing prompt requirement found. Prompt-injection resistance and extraction accuracy still need Task 5 observations; schema filtering does not prevent the model from changing values inside allowed fields.

## Logging and carried item

- Application logs in this increment contain fixed text, constant model names, numeric HTTP status, and malformed-output length. They do not log model text, SDK error messages, or image bytes. `ScanError` carries fixed messages and no SDK cause. Inspected the installed SDK's response-text getter: its warnings concern multiple candidates/non-text part names, not text or image payloads. The existing console-spy test covers model text and an SDK-message marker. No sensitive-data logging defect found in the reviewed paths.
- Task 02 **N1 is implemented for valid currency codes**: `checkTotals` defaults to SGD, formats notes using its currency argument, and receives the extraction currency. MYR match/mismatch tests preserve cents and omit `$`; normalization retains the non-SGD warning for `MYR`. S1 addresses the new malformed-currency path, not a reopening of N1's original formatting change.

## Second-opinion answers

**(a) Storage:** keep the accepted JSON demo store and disclosed ephemeral/shared-demo limitations; this task provides no reason to change storage.

**(b) Extraction:** keep Gemini for the agreed build approach; the offline transport/normalizer separation supports testing, while accuracy, live schema acceptance, cost, quota, and account access remain unverified until Task 5.

**(c) Technical Execution risk:** fix S1 before connecting extraction to persistence/stats; remaining material uncertainty is real receipt/model behavior, not a demonstrated need to change architecture.

**(d) MVP scope:** retain the agreed scope. CSV remains the optional addition with the best return after core verification, paid for by reducing decorative polish.

## Verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: 8 files, 156 tests |
| `npm run build` | PASS: client/server compilation and stock-Node shared/Gemini module smoke check |
| `npm --prefix server run typecheck` | PASS, exit 0 |
| Independent compiled-module probes, via Node stdin | PASS for abort/rejection races, real SDK with injected aborting fetch, late-rejection observation, and unreadable versus explicit-zero amounts; reproduced S1 for `RM` |

No Gemini or external network requests, credential/environment-file reads, installs, script approvals, application edits, or Git mutations were performed. Builds regenerated ignored output. Only this report was authored under `review/`. Task 4 routing/uploads and Task 5 live behavior are outside this review's verification.

**FIX FIRST — address S1 so a present foreign currency cannot become SGD; then commit the fix/response for re-review before Task 04.**
