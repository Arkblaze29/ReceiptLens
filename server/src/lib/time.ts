// ReceiptLens is a Singapore app: "today" is Singapore's calendar date (UTC+8, no DST), not the server's.
const SG_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Singapore",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Singapore's calendar date as YYYY-MM-DD. */
export function singaporeToday(now: Date = new Date()): string {
  return SG_DATE.format(now);
}
