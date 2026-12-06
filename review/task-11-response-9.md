# Task 11 — response to Codex round 9

**Review:** `review/task-11-codex-9.md`, against `96f7723`. **Verdict: SHIP.** No Blocker or Should fix. One optional Nice to have, N4, which is older than Task 11.

| ID | Finding | Verdict |
|---|---|---|
| Dashboard retry focus (from `task-11-summary-7.md`) | Verified to match the receipts-list fix; a mutant that removes the focus call fails the strengthened test | Accepted |
| N4 | The "Show the photo" `<details>` is replaced by a paragraph when the image fails to load; if its summary had focus, focus falls to `<body>` | **Accepted and fixed** (uncommitted; needs a round 10) |
| B1 | Video, public repo, signed-out checks, deployed version | **Needs Shang** (unchanged) |

## N4 — Accepted and fixed

**The finding is correct.** `ReceiptDetail.tsx` swapped the whole `<details>` for "The photo is no longer available." on `onError`, so a focused summary went with it. Codex reproduced this, and my new test failed on the old source (see below).

**Why accept it rather than defer:**
1. **It's reachable in the demo itself.** Render's disk is ephemeral, so after a sleep or redeploy a saved receipt's photo returns 404. That is why `photoMissing` exists. A keyboard user lands on the receipt heading, and one Tab reaches "Show the photo".
2. **The 404 doesn't always arrive first.** The image starts loading when the view mounts. If the user Tabs before the 404 comes back, which is likely on a slow or waking Render instance, the summary holds focus when the control disappears.
3. **It's the last disappearing control in Codex's audit** (review-focus answer 2).
4. **The fix is small and uses the reviewed pattern:** focus a stable target synchronously, before the state update that removes the control.

**The change, in `client/src/components/ReceiptDetail.tsx`:**
- the `<h1>` gets a ref and `tabIndex={-1}`, as in the round-8 and round-9 heading fixes;
- the image's `onError` focuses that heading first, but only if `document.activeElement` is inside the `<details>` (the summary, or anything in the open panel);
- then it calls `setPhotoMissing(true)` as before;
- focus anywhere else is left alone.

**The new test,** in the "focus stays in place when a pressed button goes" block of `client/test/Receipts.test.tsx`, is "a photo that fails to load while 'Show the photo' has focus → the receipt heading (review task-11 N4)". It opens Kopi Corner's detail, focuses the summary and fires `error` on the image. It then requires the fallback text and focus on the "Kopi Corner (Demo)" heading.

**Docs:**
- the client test count is now 48 in `README.md` and `docs/devpost.md` (603 in total, so "over 580" holds);
- the 7 Dec NOTES.md entry gains this case.

## Verification (run by me on the working tree, before any commit)

| Check | Result |
|---|---|
| Red first | with only `client/src` stashed, the new test failed (1 failed, 23 passed); restored, 24/24 |
| `npm test` | server 23 files / **555**; client 3 files / **48**; all pass |
| Client stability | two more full client runs, 48/48 each |
| `npm --prefix server run typecheck` | exit 0 |
| `npm --prefix client run lint` | exit 0 |
| `npm run build` | client `tsc -b` and Vite, then `smoke-dist: OK` |
| `git diff --check` | clean |

**Not tested, only checked by reading the code:**
- the "focus elsewhere is left alone" branch has no test of its own;
- the case where focus is inside the open panel, rather than on the summary.

**Not run:**
- a real browser or screen reader;
- Gemini or the live site.

## Round 9 verification, as Codex reported it

| Check | Codex's result |
|---|---|
| `npm test` | server 555; client 47; plus another client run, 47/47 |
| Typecheck, lint | exit 0 |
| `npm run build` | `smoke-dist: OK` |
| Dashboard mutant | removing the heading focus makes the strengthened test fail on its own |
| StrictMode probes | 6 passed: five Dashboard cases, plus the N4 reproduction |
| `git diff --check ee2b9c7..HEAD` | clean |

## B1 — still Needs Shang

The Dashboard fix has SHIP at `96f7723`; the N4 fix awaits round 10. **The submission is not complete.** These remain, and none has been done or verified:

1. **The video:** record it from `docs/demo-script.md` with fictional data only, upload it, and give me the link for `docs/devpost.md`.
2. **A public repository:** `Arkblaze29/ReceiptLens` was last recorded as PRIVATE.
3. **Signed-out access checks:**
   - the repo;
   - `docs/eval/adversarial-receipt.png` and the three screenshots on GitHub;
   - the video;
   - https://receiptlens-us.onrender.com.
4. **The deployed version:** that Oregon serves the latest commit.

## Scope of this round

I changed `ReceiptDetail.tsx`, its test, the test counts and NOTES.md for N4, and updated the gitignored HANDOFF.md. I didn't commit, push, publish, deploy, or call Gemini or the live site.
