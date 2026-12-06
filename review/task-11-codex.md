# Task 11 — Codex review

**Date:** 6 Dec 2026 (Asia/Singapore). **Committed state:** `c2e13c87be3b0bbcf94c9e3f0d97717e6ae5e48c` on `main`. Reviewed `git diff b363e2f..HEAD` and `git log b363e2f..HEAD`: `3a0d425` (CSV/focus) and `c2e13c8` (docs). The working tree was clean at review start.

Read the review protocol, Codex brief, root handoff, previous responses, Task 11 summary and all its listed files, including the three screenshot images. Compared documentation with owning source, NOTES, Git history and installed package metadata. Preserved Shang's decisions on CSV scope, no pre-existing work/no earlier-project mention, Claude Opus 5.5/Sol 6.1, and the fictional input/output example. The root handoff's Task 10 pending-commit state is stale; `b363e2f` already closes that review.

## Ranked findings

### Blocker

**B1 — Submission is not ready: the required video is still missing, and public access is not established.**

**Location:** `docs/devpost.md:6–7`; `review/task-11-summary.md` final-check/known-gaps sections.

The video field is still `TODO(Shang)`. A script and screenshots satisfy preparation, but do not supply the video required by the brief's submission checklist. The summary also records a PRIVATE repository, which would prevent judges from opening the source and the linked input example. A read-only GitHub connector metadata request in this review returned 404; that does not independently establish visibility (it can also mean missing connector access), and does not clear the recorded problem. No signed-out live-site check was made, as instructed.

**Fix / owner gate:** Shang records/uploads the fictional-data video and supplies its link, makes the repository publicly accessible when ready, then verifies repository, input image, screenshots, video and live demo signed out. Claude can insert the supplied link and record evidence. Leave this **Needs Shang**, not silently completed. The current live version and Task 11 deployment remain unverified; this review authorizes neither publishing nor deployment. This is a known submission blocker, separate from the code fixes below.

### Should fix

**S1 — CSV formula protection misses full-width formula prefixes accepted by the save API.**

**Location:** `server/src/lib/csv.ts:20,27–30`; related guarantee in `NOTES.md:38`.

`FORMULA_START` handles ASCII `= + - @`, tab and CR only. The actual save/export path accepts merchant/note strings beginning `＝`, `＋`, `－` or `＠` and exports them without a guard. Independent probes posted four synthetic receipts (all 201), then downloaded CSV (200); cells such as `＝1+1` and `＠SUM(1)` were unchanged. These characters survive the saved-text `.trim()` transform.

[OWASP's CSV Injection guidance](https://community.owasp.org/attacks/CSV_Injection) explicitly identifies these full-width variants as potential formula starters in some spreadsheet locales. The demonstrated defect is the reachable guard bypass; formula execution in Excel or another spreadsheet was **not** reproduced here. Its locale-dependent impact is why ASCII-only checks are insufficient for a download advertised for spreadsheets containing untrusted shared-demo text.

**Fix:** cover the full-width starters while preserving the original text, add helper and POST → CSV regressions, and keep numeric amounts separate. Include LF in the helper's dangerous-prefix handling for completeness; current user-entered leading LF is already trimmed, so it is not the demonstrated reachable bypass. Narrow the comments/NOTES claim that a spreadsheet can *never* execute a formula: spreadsheet import and save/reopen behavior prevents that universal promise. No spreadsheet dependency or export redesign is needed.

**S2 — Submission copy promises no invented data and fully fixed extraction despite the recorded unresolved failures.**

**Locations:** `README.md:24`; `docs/devpost.md:24,69,93`; `docs/demo-script.md:19`.

The new copy says anything unreadable comes back blank, “never invented”; Devpost labels an accomplishment “No invented data” and says the extraction problems “were fixed.” These statements contradict the supplied evidence and the documents' own failure-case sections. `NOTES.md:105–112` records a still-guessed date on the re-scan and still-misaligned promo lines. Calendar validation cannot distinguish a plausible invented day from printed text. Missing currency also intentionally defaults to SGD with a warning; blank extraction values are not universally preserved unchanged.

**Fix:** describe `null`/no guessing as the prompt's instruction, acknowledge that the model can still guess or misread values, and describe the correction screen as the mitigation. Specify that duplicate GST/subtotal/category problems were fixed while guessed dates and promo-line alignment remain limitations. Apply the wording consistently to README, Devpost and the spoken demo script before recording. Keep the observed successful fictional example and Shang's disclosure decisions unchanged. Describe completed SHIP reviews as Tasks 00–10 until this task's review loop closes, rather than claiming this unfinished task has already passed.

### Nice to have

**N1 — Clarify which schema fields are nullable.**

**Location:** `README.md:45`.

“Every field is present and nullable” does not match `RESPONSE_SCHEMA`: `readable` is a boolean and `items` is an array of objects, neither nullable. Say that every field is required, extracted scalar values can be null, and `readable`/`items` retain their boolean/array types. This is a documentation precision issue, not a runtime defect.

## Review-focus answers

### 1. CSV safety and exact money

- **Guard completeness:** S1 needs fixing. The existing ASCII cases work. All text columns (date, merchant, category, currency, payment method, note, id, createdAt) use `csvCell`; no bypassing text/category/currency/id column was found. Quote doubling and quoting comma/CR/LF-containing cells prevent ordinary CSV cell breakout.
- **Numeric columns:** leaving generated amounts unguarded is safe within the current saved-receipt boundary. Money validation requires safe integer cents, and formatting emits only an optional minus, digits and a decimal point. The item count is generated from the array length, not copied from text.
- **Exactness:** independently compared 100,000 sampled safe integers and 10 boundary values against a BigInt decimal oracle, including both safe-integer extrema and negative zero. All matched. The two float-rounding regression values pass. Null becomes an empty cell; negative amounts remain numeric; no division/toFixed rounding is used.
- **File shape:** fixed 12-column header, one row per receipt, UTF-8 BOM and CRLF record endings match the intended format. This exports item counts rather than individual item rows, as disclosed. Opening the file in Excel/Sheets was not tested.

### 2. CSV route, failure paths and HEAD

Independent injected-store probes confirmed GET/HEAD agree on CSV content type, attachment filename, `no-store`, content length and ETag; HEAD has no body. Both GET and HEAD with a failing `store.list()` return 500 with JSON error headers, no attachment/cache headers, and no leaked synthetic error message in the GET body. Headers are set after listing and formatting succeed.

`/api/receipts.csv` is an explicit API route before the detail route and API/static fallbacks. `/receipts/:id` also requires a slash after `receipts`, so it cannot match `/receipts.csv`. No route-shadowing regression found. Newest-first order follows the store list, and empty-store CSV still has the header.

### 3. Focus, including StrictMode

The view-identity guard is sound for the current App. It skips initial mount and StrictMode's effect replay; a committed new view focuses its heading, or `<main>` when there is none. Child list/stats updates and internal dashboard range changes do not change App's `view` and do not steal focus. Successful edit, cancel and detail transitions receive the new heading. Failed saves retain the same view; the new effect does not run.

Beyond the committed tests, **five independent jsdom probes under StrictMode passed**, checking: preservation of an already-focused element on initial load; list → detail → edit → cancel → successful save; dashboard range/data updates retaining control focus; a late scan failure after navigation retaining manual-field focus; and current scan success/failure targeting heading/main. Existing late-success guards remain covered by the committed suites. Focusing `<main>` during reading/failure is reasonable with the existing status/alert regions; this does not claim a fresh screen-reader or real-browser accessibility audit. CSS suppresses the programmatic heading/main outline and leaves control focus rules intact.

### 4. Documentation factual audit

Apart from S2/N1, the concrete implementation/history/metadata claims checked out:

| Claim group | Evidence / result |
|---|---|
| App AI model/fallback | `gemini.ts`: primary `gemini-3.5-flash-lite`; one fallback to `gemini-3.1-flash-lite` on 404/503, never on 429. Provider, schema mechanism, server-only SDK call, prompt summary and keyword category ownership agree with code. |
| Uploads/rate limits | Upload/scan code supports JPG/PNG/WebP with signatures and a 10 MiB cap; default per-IP limits are 8/minute and 60/day. No client API key path found. |
| Money, stats and storage | Integer-cent parsing, exact totals, optional null money, SGD-only sums, month ranges, shared JSON store, queued atomic writes and one Render service agree with source. |
| Counts | Independently re-run: 545 server tests / 23 files, 37 client tests / 3 files; 582 total supports “over 580.” |
| Dates/history | Git author dates/counts match 7 commits on 2 Dec, 22 on 3 Dec and 10 on 4 Dec, with the stated feature groupings; the two Task 11 commits are on 6 Dec. |
| Licences/versions | Direct package table matches installed package.json files. Lockfile totals are server 260/client 155 and the listed distributions match; server's MIT total includes busboy/streamsearch, whose lock entries omit licence metadata but installed LICENSE files identify MIT. |
| Example | Fictional input's printed values agree with its source asset; response shape, integer values, category and totals note agree with the current normalizer/checker. The 6 Dec 2.6 s scan and exact original response provenance remain Claude-recorded evidence, not a repeated live measurement by Codex. |
| Evaluation/deployment | Five initial scans, 3/5 exact item results, guessed date, $16.26 initial mismatch and blurry-photo refusal agree with NOTES. Phone flow/proxy measurements are recorded historical evidence; no current deployed-version assertion is independently established. Region cause remains an inference. |
| Setup and demo | Commands/ports match package scripts and configuration. Script labels/transitions match components, its 85 s timing fits 60–90 s, and the November example belongs under Last month during December. |
| Screenshots | All three JPGs visually inspected: fictional seeds only, including $31.00 = $21.80 + $9.20 on the dashboard and the matching seed receipt detail. No visible private data or credentials. |
| Tracked privacy/history | Read-only scan of all 41 reachable commits found no AIza-shaped key, committed private `.env`/`Receipts/`/`uploads/` path, or non-noreply author email. API-key assignments were placeholders/descriptive examples. Historical images now include the two fictional eval PNGs and three new screenshots; the summary's pre-commit “only two images ever committed” wording is stale after these commits. |

Shang's build-model names, pre-existing-work statement and choice of fictional example are accepted instructions, not independently inferred facts or reopened decisions.

### 5. AI OpenBuild submission checklist from the brief

| Required evidence | Assessment |
|---|---|
| Idea/problem/who benefits | Present. |
| AI integration with model/provider and representative input/output | Present; preserve the distinction between observed example and guarantees (S2). |
| Build demonstrated with screenshots and video | Screenshots present; script present; actual video missing (B1). |
| Documentation: stack/setup, models, AI assistance, datasets, open source, pre-existing/new dates, team | Present; metadata/history checked; accepted owner disclosures preserved. |
| Testing plus an honest limitation/failure case | Present, but contradictory guarantees and all-fixed wording need S2. |
| Links accessible without permission and publication privacy | Not cleared: repository recorded private, video absent, live signed-out/latest-version checks intentionally not run (B1). |

This assessment uses the checklist supplied in the brief; no new competition rule or deadline is asserted. Submission remains incomplete even after the local tests pass.

## Second opinions

**(a) Storage:** retain the accepted single-instance JSON demo store; no new evidence justifies a SQLite/auth migration before submission.

**(b) Extraction:** retain Gemini plus explicit human correction; observed evaluation supports the flow, without proving superiority or cost against Tesseract.

**(c) Technical Execution risk:** fix CSV protection and overclaims, then supply accessible demo evidence; shared/ephemeral data and measured-proxy drift remain disclosed constraints, not a score prediction.

**(d) MVP scope:** CSV is already the approved stretch and implemented; add no further features. Spend remaining time on these fixes, video and final access checks.

## Independent verification and limits

| Check | Result |
|---|---|
| `npm test` | PASS: 23 server files / 545 tests; 3 client files / 37 tests. |
| `npm --prefix server run typecheck` | PASS, exit 0. |
| `npm --prefix client run lint` | PASS, exit 0. |
| `npm run build` | PASS: client type-check/Vite, server compilation, `smoke-dist: OK` including local socket serving. |
| `git diff --check b363e2f..HEAD` | PASS. |
| Independent CSV probes | Exact-money sample/boundaries, GET/HEAD and clean failure cases pass; full-width save/export guard bypass reproduced (S1). |
| Independent focus probes | Five StrictMode/jsdom cases pass; temporary probe/config files created only in review/ and removed afterwards. |
| Documentation/assets/metadata | Audited as above; S2/N1 and owner submission gate B1 remain. |

No Gemini/live-site calls, credential/environment-file reads, personal-receipt reads, installations, staging, commits, pushes, deployment or publishing. Additional network reads were OWASP guidance and GitHub repository metadata (404). Tests/probes used fake scanners and synthetic data; normal build/test artifacts were regenerated by the requested checks. No application, test or documentation source was edited. Only this review report remains authored by Codex.

**FIX FIRST — resolve S1 and S2; B1 still blocks final submission until Shang supplies the video and public-access evidence. N1 is optional.**
