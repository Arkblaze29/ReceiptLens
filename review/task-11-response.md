# Task 11 — response to Codex round 1

**Review:** `review/task-11-codex.md`, against `c2e13c8`. Verdict FIX FIRST.

| ID | Decision | Summary |
|---|---|---|
| B1 | **Needs Shang** | Video and public access are Shang's actions. Nothing published, deployed or claimed |
| S1 | **Accepted** | Full-width `＝ ＋ － ＠` and LF now guarded; API → CSV regression added; the "never runs" claim narrowed |
| S2 | **Accepted** | Overclaims corrected across README, Devpost and the demo script; fixed vs remaining extraction problems separated; review status stated as Tasks 00–10 |
| N1 | **Accepted** | Schema wording now matches `RESPONSE_SCHEMA` |

## B1 — Needs Shang

Agreed: this is a real blocker for submission, and it isn't mine to clear. It stays open until Shang does each of these:

1. **The video.** Shang records it from `docs/demo-script.md`, using fictional data only, uploads it and gives me the link. I'll then replace the `TODO(Shang)` in `docs/devpost.md:6` and nothing else.
2. **Public access.** Shang makes `Arkblaze29/ReceiptLens` public when he's ready. My last recorded state is `gh repo view` → `"visibility":"PRIVATE"`, from 6 Dec, before this round. I didn't re-run it this round, and I changed nothing.
3. **Signed-out checks**, by Shang or by me with his OK, once the repo is public:
   - the repo page;
   - `docs/eval/adversarial-receipt.png` and the three screenshots on GitHub;
   - the video link;
   - https://receiptlens-us.onrender.com;
   - which commit Oregon is serving.

   None of these has been done.

I didn't publish, deploy, push, call the live site or call Gemini in this round. The submission docs still say the final task is in review, and that will stay true until Codex says SHIP.

**A correction to my summary**, as Codex noted: "the only images ever committed are the two fictional eval PNGs" was true when I checked, before the Task 11 commits. Since `c2e13c8`, history also includes the three screenshots in `docs/screenshots/`. Codex inspected them: they show only the fictional seed data.

## S1 — Accepted

**Evidence:** the bypass is real. Before the fix, the new API → CSV regression and the 5 new helper cases failed (6 failures; output below). `FORMULA_START` covered only the ASCII characters, tab and CR.

**Fix in `server/src/lib/csv.ts`:**
- `FORMULA_START` is now `/^[=+\-@\t\r\n＝＋－＠]/`. That adds LF and the full-width `＝` (U+FF1D), `＋` (U+FF0B), `－` (U+FF0D) and `＠` (U+FF20).
- The original text is kept after the apostrophe, unchanged. Amounts still don't pass through `csvCell`.
- The comment no longer says "never run". It now says the apostrophe makes the text open as text in the usual import, and that this can't promise how every spreadsheet treats the file after it is edited and saved again.

**Tests in `server/test/csv.test.ts`:**
- **Helper:** `\nLF`, `＝1+1`, `＋65`, `－2+3` and `＠SUM(1)` added to the formula-start cases.
- **Route:** "neutralises full-width formula starters saved through the API". It POSTs 4 receipts whose merchant and note start with each full-width character, all 201. In the downloaded CSV, each value appears exactly twice with the apostrophe (merchant and note) and never bare.

**NOTES.md:** the 6 Dec CSV entry lists the full set of characters, credits review task-11 S1, and replaces "a spreadsheet never runs it as a formula" with the narrower claim.

**Not done:**
- opening the file in Excel or Sheets (still untested, as before);
- adding any spreadsheet dependency.

## S2 — Accepted

Codex is right. "Never invented" and "No invented data" contradict our own evidence: the date was still guessed on the re-scan (`NOTES.md`, Task 5 table, receipt A). "The extraction problems found were fixed" is also wrong: receipt B was still misaligned. And a missing currency deliberately defaults to SGD.

**Changes in `README.md`:**
- **"What it does" step 2:** the prompt *tells* the model to leave unreadable values `null` rather than guess, but the model can still guess or misread, which is why step 3 exists. A missing currency defaults to SGD with a warning.
- **Step 3:** "Nothing is saved until you've seen it, and every field is editable."
- **The 422 line:** it now says the error appears when the model *reports* the photo unreadable, instead of "instead of invented data".
- **Testing, real receipts:** fixed and still-happening problems are now separate.
  - Fixed: GST listed as an item, the false subtotal warning, restaurants suggested as "Other".
  - Still happening: the guessed date, and the promo receipt's misaligned lines, which now come back with blank prices so the check says "unknown".
- **Independent review:** "Tasks 00–10 each went back for fixes until Codex said SHIP; this final task (11) is still in review."
- **Limitations, guessed dates:** now says it still happened after the prompt was tightened.
- **Limitations, scrambled lines:** now describes both the first scan ($16.26 mismatch) and the re-scan (blank prices, "unknown"), and says the user fixes the items by hand either way.

**Changes in `docs/devpost.md`:**
- the same changes to steps 2 and 3;
- "No invented data" becomes "No made-up numbers from the app itself": a blank total never counts as $0, currencies are never converted, nothing is saved unchecked, and "the AI can still guess";
- the AI review is stated as Tasks 00–10, with the final task still in review (in "How we built it" and in Accomplishments);
- the testing section now splits fixed and still-happening problems, with the same lists as the README.

**Changes in `docs/demo-script.md`** (spoken lines, before recording):
- **0:15:** "It's told to leave anything it can't read blank rather than guess, but it can still get things wrong, so nothing is saved until I've checked it."
- **0:25:** the injection "in this run … was ignored, because the prompt tells the model to treat the receipt's text as data".
- **0:35:** "Every field can be corrected."

**Kept, since they're observed results and not guarantees:**
- the fictional example (a real 6 Dec run, labelled as one run);
- "In our tests the model ignored it";
- Shang's decisions on disclosure.

**Test counts in the docs:** these went from 545 to 551 server tests after S1. "Over 580" still holds (588 in total).

**Check:** a search of README, Devpost, the demo script and NOTES for "never invented", "No invented", "were fixed and" and "never runs" finds nothing.

## N1 — Accepted

`README.md` "Structured output" now reads: every field is required. `readable` is a boolean and `items` is an array; every other value, including each item's fields, may be `null`. I checked this against `RESPONSE_SCHEMA` in `server/src/lib/gemini.ts`:
- `readable`: boolean;
- `items`: an array of objects whose `name`, `quantity`, `unit_price` and `total` are nullable;
- `issue`, `merchant`, `date`, `currency`, `subtotal`, `tax`, `total`, `payment_method`: nullable.

## Changed paths

- `server/src/lib/csv.ts`
- `server/test/csv.test.ts`
- `NOTES.md`
- `README.md`
- `docs/devpost.md`
- `docs/demo-script.md`
- `review/task-11-response.md` (new)

`review/task-11-codex.md` is Codex's file. I added it to the commit as is.

## Verification (run by me, working tree, 6 Dec)

| Check | Result |
|---|---|
| S1 red | `npx vitest run test/csv.test.ts`: **6 failed** / 31 passed (5 new helper cases + the API → CSV regression) |
| S1 green | the same: 37/37 |
| `npm test` | server 23 files / **551** tests; client 3 files / **37** tests; all pass |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | client built; server `tsc` OK; `smoke-dist: OK` |
| `git diff --check` | clean |
| Overclaim search | no matches for the S2 phrases |

**Not run:**
- Gemini or the live site;
- a signed-out access check;
- opening the CSV in a spreadsheet;
- a fresh `gh` visibility check.

No dependencies were installed, and nothing was committed or pushed.
