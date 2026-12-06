# Task 11 summary: polish, docs, submission (M3)

**Task:** plan Task 11, "Polish, docs, submission", milestone M3 (Ship). Started 6 Dec 2026 on Shang's go-ahead, after Task 10 closed with SHIP at `b363e2f`. Shang chose to include the optional CSV export.

## What was done

**Step 1: focus on navigation** (carried from task-09):
- `client/src/App.tsx`: an effect keyed on `view` moves focus to the new view's `main h1` after each view change, or to `<main>` itself when there is no heading (the reading screen). The target gets `tabIndex = -1`.
  - It compares the view by identity, not a "first run" flag, so StrictMode's double effect run in development doesn't move focus on first load.
  - A failed save doesn't change the view, so focus stays in the form.
- `client/src/index.css`: no outline on a heading or `<main>` that got focus this way. They aren't controls, and `:focus-visible` rings on real controls are unchanged.
- `client/test/App.test.tsx`: 6 new screen tests:
  - no move on first load under `<StrictMode>`;
  - Receipts and Dashboard tabs;
  - going back to the start;
  - scan → reading screen (`<main>`) → check screen heading;
  - a failed save keeps focus off the heading.

**Stretch: CSV export** (Shang said yes):
- `server/src/lib/csv.ts` (new):
  - `centsToDecimal`: exact digits, never float maths; `null` → empty.
  - `csvCell`: RFC 4180 quoting. Text starting with `= + - @ \t \r` gets a leading apostrophe (OWASP "CSV injection"). Amounts never pass through it, so a discount stays a number.
  - `receiptsToCsv`: UTF-8 BOM, a fixed header, one row per receipt, CRLF.
- `server/src/routes/receipts.ts`: `GET /api/receipts.csv` takes the store's newest-first list. Its headers are `text/csv; charset=utf-8`, `attachment; filename="receiptlens-receipts.csv"` and `no-store`. They are set only after `store.list()` resolves, so a store failure is the usual JSON 500 without a `Content-Disposition`.
- `client/src/lib/api.ts` (`csvUrl`), `client/src/components/ReceiptList.tsx` and `client/src/index.css`: a "Download CSV" link (`<a download>`, styled as a button, 44 px) under the list. It appears only when the list has receipts.
- `server/test/csv.test.ts` (new, 31 tests) and `client/test/Receipts.test.tsx` (1 new test, and the empty state now asserts there's no link).

**Steps 2 and 2b: README and credits:**
- `README.md` (new):
  - what it is, who it's for and the problem; the live demo and repo links; screenshots;
  - how the AI works: the model, the fallback rule, a prompt summary, the schema field list, the server-side checks, and prompt injection;
  - one **real** input → JSON example;
  - testing, limitations (with the real M1 failure case and how the check screen handles it), the stack, how to run it locally;
  - the credits: team, AI used to build it, pre-existing vs new work dated from `git log`, open-source components, data.
- `docs/screenshots/{scan,dashboard,receipt}.jpg` (new): 375 px screenshots of the local production build with only the seed data.

**Step 3:** `docs/demo-script.md` (new): a timed 60–90 s script with preparation and recovery notes.

**Step 4:** `docs/devpost.md` (new): the Devpost fields from brief §6, plus the required input/output, testing and limitations, team and credits sections.

**Other changes:**
- `NOTES.md`: two 6 Dec entries (focus; CSV).
- `docs/superpowers/plans/2026-12-02-receiptlens.md`: Task 11 Steps 2 and 2b now record Shang's 6 Dec decision on pre-existing work (below).

## Why, and deviations

- **Pre-existing work: "none" (Shang, 6 Dec).** No code from an earlier project was copied, and Shang asked that earlier projects not be mentioned in the README or Devpost text. This replaces plan item 2b(6). I updated the plan lines to match. The historical `review/task-00-response.md` is left as written.
- **Model names (Shang, 6 Dec):** Claude Code used Claude Opus 5.5 and Codex used Sol 6.1, in every session.
- **The input → JSON example uses the fictional adversarial receipt, not a redacted real one.** The plan said "real input… with personal data redacted". A real model response on a fictional receipt needs no redaction, and it also shows the injection being ignored.
  - With Shang's OK I ran **one** local scan (6 Dec): HTTP 200 in 2.6 s, every printed value correct, quantities `null` (they aren't printed), total 2180 (the injection was ignored), category `Other`.
  - The primary model answered: a fallback only follows a primary failure, which is always logged, and none was.
  - The JSON in the README is the response with its values unchanged, re-indented for reading.
  - The uploaded copy was deleted, and the store still held only the 4 seeds (a scan saves nothing), so no reset was needed.
- **The CSV has one row per receipt with an item count**, not one row per item. That's simpler for a budget spreadsheet; item rows would be an easy later addition.
- **CSV BOM:** Excel needs it to read UTF-8 names. Other readers ignore it.
- **Polish was kept small:** the focus change and the CSV link only. The other limitations carried from Task 09 (the detail view isn't re-fetched; confirmations are inline) were already disclosed and accepted, and are unchanged.
- **The Task 10 candidates "security headers / compression" were not done.** They're not in the plan, and adding them on submission day risks the deploy.

## Verification (run by me, 6 Dec, on the working tree)

- **Tests:**
  - `npm test`: server 23 files / **545** tests, client 3 files / **37** tests, all passing.
  - Before this task the counts were 514 and 30.
- **Checks:**
  - `npm --prefix server run typecheck`: exit 0.
  - `npm --prefix client run lint` (oxlint): clean.
  - `npm run build`: client built, server `tsc` OK, `smoke-dist: OK`.
  - `git diff --check`: clean.
- **Red first:**
  - the 4 positive focus tests failed before the implementation;
  - the CSV tests failed (module missing);
  - the client link test failed.
- **Mutants:**
  - Focus effect with no identity guard: the StrictMode first-load test fails.
  - CSV formula guard disabled: 7 tests fail.
  - `centsToDecimal` as `(cents / 100).toFixed(2)`: at first **this survived**. I found two large values where the float version gives wrong cents (9007199254740990 → "…09.91" instead of "…09.90", and -9007199254740985), added them, and it now fails 2 tests.
- **Browser** (local, the built-in browser):
  - Dev server: focus was on `BODY` on load, then on `H1 "Receipts"` after the tab was pressed, with computed outline `none`.
  - Production build (`npm start`): the CSV link is 44 px with `download`; the response was 200 `text/csv; charset=utf-8` with the attachment filename; the raw bytes start `EF BB BF`; the 4 seed rows were correct.
- **Step 5 final check:**
  - The current files and new untracked files have no `.env`, no key-shaped string (`AIza…`), and nothing from `Receipts/` or `uploads/`. `server/.env`, `Receipts/`, `uploads/` and `data/receipts.json` are gitignored (`git check-ignore -v`).
  - **Across the full git history:** there are 0 key-shaped strings; the only `GEMINI_API_KEY=` ever added is the placeholder; the only images ever committed are the two fictional `docs/eval/` receipts; there's no `.env`, `Receipts/` or `uploads/` path; and the commit emails are GitHub noreply addresses.
  - **The GitHub repo is PRIVATE** (`gh repo view` → `"visibility":"PRIVATE"`; a logged-out request gets 404). Devpost requires links that open without permission, so **Shang must make it public before submitting**. Not done: it's Shang's action.
- **Not verified:**
  - that the live site opens logged out (not requested this session; no live calls without Shang's OK);
  - that Oregon runs the latest commit;
  - opening the CSV in Excel or Google Sheets;
  - whether the README's relative links and images render on GitHub (the files exist; rendering needs a public repo).
  - The video link in `docs/devpost.md` is a `TODO(Shang)`, because the video isn't recorded yet.

## Known gaps / risks

- **The repo is private** (above). This blocks submission until Shang changes it.
- `docs/devpost.md` has one `TODO(Shang)`: the video link.
- **Gemini output varies:** another scan of the same receipt may differ slightly from the README example (for example the item names' case). The example is labelled as one real run with a date.
- **Focus:** the scanning → failed transition moves focus to `<main>`. The error is still announced through `role="alert"`, but keyboard users must Tab to "Try again".
- **CSV columns are fixed:** a later change to `Receipt` fields won't appear in the CSV unless `csv.ts` is updated, and no type check enforces this.

## Review focus

1. **CSV safety:**
   - Is the formula guard complete enough for the cells we emit, given that receipt text comes from anyone's photo?
   - Can any code path send a text field, or the `category`, `currency` or `id`, unescaped?
   - Is leaving amounts un-guarded safe, given that they're always generated from integers?
2. **Route:** do the headers and status hold up for failure paths (a store error before the headers are sent) and for HEAD? Can `/receipts.csv` be shadowed by `/receipts/:id` or the static fallback?
3. **Focus effect:**
   - Does keying on `view` identity misfire anywhere: a scan that finishes after navigation (invalidated, so no `setView`), the edit → detail transitions, or the dashboard's internal range changes?
   - Is focusing `<main>` on the reading screen reasonable?
4. **Docs accuracy:** check every factual claim in `README.md`, `docs/devpost.md` and `docs/demo-script.md` against the code, `NOTES.md` and `git log`. Specifically:
   - model names and the fallback rule;
   - scan limits 8/minute and 60/day;
   - test counts;
   - per-day commit counts (7 / 22 / 10);
   - lockfile licence counts (server 260, client 155);
   - the failure-case description;
   - "pre-existing: none".
5. **Submission compliance:** against the AI OpenBuild checklist in the review brief:
   - idea, AI shown with input/output, build demonstrated, documentation (stack, model provider, datasets, open source, AI assistance, pre-existing vs new), limitations with a failure case and testing, team.
   - Is anything missing or overstated?

## Files to review

- `client/src/App.tsx`, `client/src/index.css`, `client/src/lib/api.ts`, `client/src/components/ReceiptList.tsx`
- `client/test/App.test.tsx`, `client/test/Receipts.test.tsx`
- `server/src/lib/csv.ts`, `server/src/routes/receipts.ts`, `server/test/csv.test.ts`
- `README.md`, `docs/devpost.md`, `docs/demo-script.md`, `docs/screenshots/*.jpg`
- `NOTES.md` (the 6 Dec entries), `docs/superpowers/plans/2026-12-02-receiptlens.md` (Task 11 Steps 2 and 2b)
