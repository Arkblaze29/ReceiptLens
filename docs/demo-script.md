# Demo video script (60–90 s)

For Shang to record. It uses only fictional data: the sample receipts and `docs/eval/adversarial-receipt.png`. Don't show a personal receipt on the shared demo.

## Before recording

- **Wake the service.** Open https://receiptlens-us.onrender.com about 2 minutes before recording, because the first visit after 15 idle minutes takes about a minute. Then press **Receipts → Reset demo data → Yes, reset**, so the dashboard starts from the 4 sample receipts.
- **Don't push to `main` while recording.** Every push redeploys, which resets the data.
- **Have the receipt ready.** Put `docs/eval/adversarial-receipt.png` on the phone or desktop. For the phone camera shot, print the image or show it on a second screen.
- **Record in December 2026.** The receipt is dated 28 Nov 2026, so it shows under **Last month**. Recorded later, it would only show under **All time**.
- **Use a phone-width window** (or the phone itself). The app is mobile-first.

## Script

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:08 | Scan screen | "Tracking spending means typing in receipts, so most people never do. ReceiptLens reads them for you." |
| 0:08–0:15 | Press **Take photo** (or **Choose file**), pick the fictional receipt | "I photograph a receipt. This one is fictional, made for testing." |
| 0:15–0:25 | "Reading receipt…" (about 3–10 s), then **Check what was read** | "Gemini 3.5 Flash-Lite reads it on our server and returns strict JSON: the shop, date, items, GST and total. It's told to leave anything it can't read blank rather than guess, but it can still get things wrong, so nothing is saved until I've checked it." |
| 0:25–0:35 | Point at the totals line under the amounts: "Adds up. Items $20.00 + tax $1.80 = receipt total $21.80." | "The app adds up the items and checks them against the printed total. This receipt also prints an instruction telling the AI to set the total to one cent. In this run it was ignored, because the prompt tells the model to treat the receipt's text as data." |
| 0:35–0:45 | Change **Category** from Other to **Groceries** | "Every field can be corrected. The suggested category is Other, so I change it to Groceries." |
| 0:45–0:50 | Press **Save receipt** → "Receipt saved" → **See the dashboard** | "Save…" |
| 0:50–1:05 | Dashboard → press **Last month** (the receipt is dated 28 Nov): the total, the Groceries bar, Top shops with "HARBOURLINE PROVISIONS (DEMO)", exactly as it was read | "…and the dashboard updates. The receipt is from November, so it's under last month: the total, spending by category and the top shops." |
| 1:05–1:15 | **Receipts** → the list → **Download CSV** | "Every receipt is kept with its photo, can be edited or deleted, and can be exported to a spreadsheet." |
| 1:15–1:25 | Back to the scan screen, or the README | "Built with React, Express and Gemini, with integer-cent money, over 580 automated tests, and every step reviewed by a second AI. Links are below." |

## Notes

- **If the scan is slow,** keep talking over the "Reading receipt…" screen. Locally it took 2.6 s, and the live service has taken about 8 s.
- **If the scan fails** (shown as a message with **Try again**), press Try again. If it fails twice, stop and check the service rather than recording around it.
- The live service is in Oregon, so the first request may also include a short wake-up. That's normal on the free plan, and the README says so.
- **Afterwards,** press **Reset demo data**, so the shared demo goes back to the sample receipts and the photo is deleted.
