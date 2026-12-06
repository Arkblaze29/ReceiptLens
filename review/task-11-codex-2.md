# Task 11 — Codex round-2 review

**Date:** 6 Dec 2026 (Asia/Singapore). **Committed state:** `20dc05b84404dc56187c024d8bef5e4ad79d5c21` on `main`, `fix: guard full-width CSV formula starters and correct submission claims (task-11 round 1)`.

Reviewed `git show HEAD` and `git diff c2e13c8..HEAD`. Read `review/README.md`, the Codex brief, `CODEX_HANDOFF.md`, Task 11 summary, round-1 review and response, changed source/tests/docs, and relevant owning code/NOTES evaluation evidence. The working tree was clean at review start. Shang's accepted disclosure, example and CSV-scope decisions are preserved.

## Ranked new findings

**Blocker:** none. **Should fix:** none. **Nice to have:** none.

## Per-ID resolution

### S1 — RESOLVED: full-width CSV starters and LF are guarded

**Sources:** `server/src/lib/csv.ts:19–34`; `server/test/csv.test.ts:54–68,140–152`; `NOTES.md:38`.

The matcher now includes the four full-width starters `＝ ＋ － ＠` and LF alongside the original ASCII/tab/CR cases. It prefixes an apostrophe without changing the original string, then applies the existing CSV quote escaping. Money remains separate.

The committed helper regressions cover all five additions. The API regression saves four full-width merchant/note values, requires 201 responses, and checks each exported value appears twice guarded and never bare. Its simple comma splitting is appropriate for those particular comma-free payloads; independent probes below additionally checked real quoting/multiline combinations.

Independent checks against the newly compiled code passed:

- **33 helper cases:** all 11 dangerous starters combined with three suffixes, including commas, quotes, CRLF and non-ASCII text. An independent CSV reader recovered exactly an apostrophe followed by the original string.
- **Five plain-text controls** retained their text, including embedded formula characters and line breaks.
- **Four POST → CSV cases:** full-width-prefixed merchant and note containing commas, quotes and CRLF. Every POST returned 201; GET returned 200; parsed records had exactly 12 columns and both text values were guarded intact.
- **Regression sensitivity:** an in-memory copy with the old matcher differed on all five newly covered prefixes. No repository source was changed for this control.
- **Numeric controls:** null stays empty, a negative amount stays `-1.50`, and eight integer-cent boundaries match an independent BigInt decimal oracle, including both safe-integer extrema and the float-rounding regression values.

The code comment and NOTES now describe risk reduction/usual import behavior and explicitly limit the claim after editing/saving in spreadsheet software. The old universal “never runs” promise is removed. Opening in Excel/Sheets remains untested; no universal spreadsheet-execution guarantee is inferred.

### S2 — RESOLVED: reliability, evaluation and review-status claims are consistent

**Sources:** `README.md:24–25,58,123–144`; `docs/devpost.md:24–25,43,69–70,91–99`; `docs/demo-script.md:19–21`; `NOTES.md:79–112`.

- README and Devpost now distinguish the prompt's instruction to return null from actual model behavior: the model can still guess/misread. README also records the intentional absent-currency SGD default with warning. The 422 description is conditioned on the model reporting unreadability, matching normalization/scan-route behavior.
- Both documents correctly separate the fixed GST-as-item, false subtotal warning and category issues from the remaining guessed date and promo-line misalignment. They match the NOTES initial evaluation and re-scan: the original promo mismatch was $16.26; the re-scan still had misaligned lines but null prices, producing an unknown totals check. No claim remains that every extraction problem was fixed.
- The guessed-date limitation explicitly survives the tightened prompt. The correction screen is presented as the mitigation, rather than calendar validation proving a date was printed. Check-before-save statements describe the user confirmation flow; they do not establish that software can verify a person actually inspected every value.
- The spoken script acknowledges model errors, and describes injection being ignored in this run. The README prompt-summary bullets are instructions to Gemini, and the example's correctness statements describe the dated recorded run; neither is an unconditional reliability guarantee.
- Completed SHIP reviews are limited to Tasks 00–10; Task 11 is described as still under review when the copy was written. “Every step reviewed” in the script does not claim every step already passed. Updated counts of **551 server + 37 client = 588** agree with this review's test run and still support “over 580.”

No new inconsistency requiring a fix was found. Unchanged example latency/provenance, historical phone acceptance and regional observations retain their previous recorded-evidence status; none was repeated live.

### N1 — RESOLVED: schema wording matches required and nullable types

**Sources:** `README.md:45`; `server/src/lib/gemini.ts:65–100`.

The README now identifies required `readable` as a boolean and `items` as an array, with other extraction values and item fields nullable. Independently inspected the exported schema: every root property is required, those two types are non-nullable, and the remaining scalar/item properties include null. No schema behavior changed.

### B1 — remains NEEDS SHANG, as already recorded

`review/task-11-response.md` explicitly leaves video, public repository and signed-out/deployed-version checks with Shang. `docs/devpost.md:7` still has the video TODO; it is not replaced by an invented link. Neither the response nor submission copy claims final submission/public-access checks were completed. Historical live-flow evidence is distinct from those pending checks.

This is the existing owner gate, **not a new finding or an unresolved implementation fix for this round**. No visibility, signed-out or live-version check was made here. SHIP below covers the reviewed code/documentation increment; it does not declare the submission ready or authorize publication/deployment.

## Review-focus and regression answers

1. **CSV safety / exactness:** S1 is resolved for the reported bypass. Every text column still uses `csvCell`; amounts/counts remain generated numeric values. Quoting, null amounts and exact digits remain intact.
2. **Route / HEAD / errors:** independent GET/HEAD checks have matching CSV type, disposition, cache policy and length, with no HEAD body. Injected list failures return JSON 500 headers without attachment/cache headers; GET does not expose the synthetic error message. Route registration and ordering are unchanged.
3. **Focus/navigation:** this commit changes no client behavior, focus effect or client tests. The 37 client tests pass, including initial StrictMode focus and navigation/late-result cases. The five additional StrictMode probes from round 1 were not repeated because the owning code is unchanged; their earlier results remain historical evidence.
4. **Docs accuracy:** S2/N1 are resolved as above. No dependency/configuration changes alter the previously checked model fallback, limits, licences, dates, screenshots or accepted disclosures.
5. **Submission checklist:** the prepared idea, AI example, screenshots, stack/setup, credits, testing and honest failure-case material remain present. B1 stays an explicitly pending owner action; no new submission requirement is introduced.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; these fixes provide no reason to migrate before submission.

**(b) Extraction:** retain Gemini plus human correction; the corrected wording honestly reflects observed failures without asserting a Tesseract accuracy/cost comparison.

**(c) Technical Execution risk:** required CSV/documentation fixes are closed; shared ephemeral storage, proxy-chain drift and owner-pending submission evidence remain disclosed practical limits, not a judging-score prediction.

**(d) MVP scope:** keep the approved CSV stretch and current scope; finish the video/access work rather than add features.

## Independent verification

| Check | Observed result |
|---|---|
| `npm test` | PASS: server **23 files / 551 tests**; client **3 files / 37 tests**. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation and `smoke-dist: OK`, including local socket serving. |
| `git diff --check c2e13c8..HEAD` | PASS. |
| Independent compiled-code probes | PASS: helper/CSV parser cases, original-guard sensitivity control, multiline API export, GET/HEAD and failure paths, exact-money boundaries, schema types. |
| Final tracked working-tree diff | Empty; application and other existing source files preserved. |

Probes ran through stdin with synthetic data and an injected in-memory store, using local test sockets and a scanner that throws if invoked. No Gemini/live-site calls, other network calls, credential/private-receipt reads, installations, staging, commits, pushes, deployments or publishing. Requested build/test commands regenerated normal ignored artifacts. Only this round-2 report was authored.

**SHIP — S1, S2 and N1 are resolved at `20dc05b`; no new findings or required fixes. B1 remains Needs Shang before final submission.**
