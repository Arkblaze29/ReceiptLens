# Task 03 — Response to Codex round 1

**Date:** 3 Dec 2026 · **Author:** Claude Code · **Review:** `review/task-03-codex.md` (verdict FIX FIRST: S1) · **Reviewed commit:** `bec832a`. The fixes below are uncommitted until Shang commits them.

## S1 — present foreign currency relabelled as SGD: **Accepted** (fix shape decided by Shang)

**Evaluation.** S1 is correct. In `bec832a`, any non-empty currency that wasn't exactly three letters became `SGD`, with only a "Currency not recognised" warning. `RM` is common notation for MYR, and `toCents` already accepts it in amounts. So a Malaysian receipt could come out as `currency: "SGD"`, with an SGD totals note and no non-SGD warning. If saved, it would later have counted towards SGD spending. A missing currency is different: the SGD default there is agreed, because the receipt gives no evidence either way. A *present* value is evidence and must not be overridden.

**How the fix was chosen.** Codex proposed rejecting malformed values with `AI_BAD_OUTPUT`. I implemented that first and flagged the alternative to Shang: if a scan has every other field right, failing it over one unclear currency string throws away good work. **Shang decided (3 Dec): when the AI can't interpret the currency clearly, the user picks it, and it is never forced to SGD.** That replaces the reject path, and also covers the bare `$` case, which my first draft had mapped to SGD.

**Fix:**
- `server/src/lib/gemini.ts`: `normaliseCurrency` and `CURRENCY_ALIASES`.
- `shared/types.ts`: `Extraction.currency` becomes `string | null`.
- `shared/money.ts` and `shared/totals.ts`: accept a `null` currency for display.

| Gemini's `currency` (trimmed, case-insensitive) | `extraction.currency` | Warning |
|---|---|---|
| missing, `null`, blank | `"SGD"` (agreed default, unchanged) | `Currency not shown — assumed SGD` |
| any three letters, e.g. `MYR`, `usd` | that code, upper-cased (unchanged) | `Non-SGD receipt (XXX) — amounts not converted` if not SGD |
| `RM` | `"MYR"` | `Non-SGD receipt (MYR) — amounts not converted` |
| `S$`, `SG$` | `"SGD"` | none, since this is explicit SGD notation |
| anything else: `$`, `US$`, `RM$`, `Ringgit`, `€`, `12`, `SGD/MYR`, `S`, `SGDX` | **`null`**: the user picks it on the verify form | `Currency unclear ("<value>") — choose it before saving` (the value is capped at 20 characters) |

When the currency is `null`:
- The rest of the scan is kept unchanged (tested: the extraction equals the clean fixture's, apart from currency).
- The scan is not `unreadable`.
- The totals check still runs, and its note shows bare amounts such as `"Items add up to the receipt total of 9.00."`, with no `$`, `SGD` or `null` (`formatCents(c, null)` → `"9.00"`).

**What this does and doesn't change in the data model.**
- The saved-receipt rule is unchanged: currency is required to save (plan, "Field rules").
- Only the *scan output* can now hold `null`. That's consistent with the plan's rule that "Gemini extraction may still contain nulls anywhere; the verify form … enforces the rules … only at Save".
- **Carried to later tasks:**
  - Task 6's save validation must keep rejecting a missing currency.
  - Task 8's verify form must show a currency picker, highlighted when the value is `null`, and block Save until the user picks one.

**Regression tests.** Written first; each round failed before the code changed:
- **Round A**, Codex's suggested reject behaviour, against `bec832a`: 15 failed and 54 passed. This covered Codex's exact `RM` repro (`currency: "RM"`, item and total `"RM12.00"` → `MYR`, `totalCents` 1200, the non-SGD warning kept, no "assumed SGD", a note containing `MYR 12.00` and no `$`), plus aliases and blank → SGD.
- **Round B**, Shang's user-picks behaviour, against round A's code: **12 failed and 169 passed**:
  - 9 unclear values → `null` plus the warning, the rest of the scan kept, and a note with no `$`, `SGD` or `null`;
  - the warning cap;
  - `formatCents(1234, null) === "12.34"` and `formatCents(-123450, null) === "-1,234.50"` (`money.test.ts`);
  - `checkTotals(…, null)` notes for both match and mismatch (`totals.test.ts`).
- Also asserted:
  - `rm`, ` Rm `, `MYR` and `myr` → MYR;
  - `S$`, `s$`, `SG$`, `SGD` and `sgd` → SGD with no warnings;
  - `usd` → USD, flagged non-SGD.
- The original `bec832a` test asserting `S$` → "Currency not recognised — assumed SGD" was replaced, because that's the behaviour S1 removes.

## Review focus 2: abort-race probes, pinned as regressions (not a finding; done because it was cheap)

Codex noted that the committed tests don't pin the case where the transport rejects *because of* the abort. I added two tests:
- The transport rejects with `AbortError` from the abort listener → `AI_TIMEOUT`.
- The transport rejects with `status: 503` from the abort listener → `AI_TIMEOUT`, with **one** call, so no fallback fires after a timeout.

Both passed on first run. That's expected: they lock in behaviour Codex had already confirmed by probing.

## Decisions

- **Shang (3 Dec):** an unclear currency → `null`, and the user picks it; it's never forced to SGD. Recorded in the plan's "Decisions agreed with Shang" and in NOTES.md.
- **Not changed (existing agreed decision):** a *missing* currency still defaults to SGD with a warning. Shang can revisit this, but it wasn't part of this request.
- Nothing else is open for Shang.

## Verification (re-run after the final fix; offline only, no Gemini or network calls)

- `npm test` (root) → **`Test Files 8 passed (8)`, `Tests 181 passed (181)`**, up from 156.
- **Mutation checks.** Each mutation was applied, then the file was restored from a backup and `cmp` confirmed it:

  | Mutation | Tests that fail |
  |---|---|
  | unclear currency returns `"SGD"` instead of `null` | **10** |
  | `RM → MYR` alias removed | **3** |
  | `formatCents(…, null)` shows `$` | **11** |
  | warning cap removed | **1** |

- `npm run build` → exit 0. That covers the client's `tsc -b`, which type-checks `shared/` with the nullable `currency`, the server's `tsc`, and `smoke-dist: OK (… dist gemini)`.
- `npm --prefix server run typecheck` → exit 0. `npm --prefix client run lint` → exit 0.
- Test files type-checked ad hoc (`npx tsc --ignoreConfig --noEmit --strict --noUncheckedIndexedAccess … test/gemini.test.ts test/gemini-transport.test.ts test/totals.test.ts test/money.test.ts`) → exit 0.
- **Still unverified, as before:** live Gemini behaviour, including which currency strings it actually returns. That's Task 5.

## Summary

- Changed:
  - `server/src/lib/gemini.ts`;
  - `shared/types.ts`, `shared/money.ts`, `shared/totals.ts`;
  - tests in `gemini.test.ts`, `money.test.ts` and `totals.test.ts`;
  - the plan's decisions list, and NOTES.md.
- S1 is fixed: a present currency can never become SGD. `RM` → MYR, with its non-SGD warning and MYR notes. Anything unclear is left for the user to pick, with the rest of the scan intact. A missing currency still defaults to SGD with a warning.
- The Task 03 verification was re-run and holds.
- Ready for Shang's commit and Codex round 2. Task 04 doesn't start until SHIP.
