import type { Receipt } from "../../../shared/types.js";

/** One row per receipt; line items are counted, not listed. */
export const CSV_HEADER = [
  "date", "merchant", "category", "currency", "total", "subtotal", "tax",
  "payment_method", "item_count", "note", "id", "created_at",
] as const;

/**
 * Integer cents → a plain decimal a spreadsheet reads as a number ("21.80", "-1.50"): no currency sign, no
 * grouping, no float maths. A blank amount stays blank, never 0.
 */
export function centsToDecimal(cents: number | null): string {
  if (cents === null) return "";
  const digits = String(Math.abs(cents)).padStart(3, "0");
  return `${cents < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/**
 * Characters that can start a formula in a spreadsheet (OWASP "CSV injection"): = + - @, tab, CR, LF, and the
 * full-width = + - @ (U+FF1D, U+FF0B, U+FF0D, U+FF20), which some locales also accept (review task-11 S1). The
 * small-form = + - (U+FE66, U+FE62, U+FE63) and the minus sign (U+2212) are guarded too, as a precaution: it's
 * unverified whether any spreadsheet treats them as formula starters.
 */
const FORMULA_START = /^[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20\uFE62\uFE63\uFE66\u2212]/;

/**
 * One RFC 4180 text cell. Text starting with a formula character gets a leading apostrophe, so that receipt text
 * (from a photo, so from anyone) opens as text rather than as a formula in the usual spreadsheet import. This
 * reduces the risk; it can't promise how every spreadsheet treats the file after it's edited and saved again.
 * The original text is kept after the apostrophe. Amounts don't pass through here, so a negative amount stays a number.
 */
export function csvCell(value: string | null): string {
  if (value === null) return "";
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The whole file: a UTF-8 BOM (so Excel shows non-ASCII names correctly), the header, then CRLF-ended rows. */
export function receiptsToCsv(receipts: Receipt[]): string {
  const rows = receipts.map((r) =>
    [
      csvCell(r.date),
      csvCell(r.merchant),
      csvCell(r.category),
      csvCell(r.currency),
      centsToDecimal(r.totalCents),
      centsToDecimal(r.subtotalCents),
      centsToDecimal(r.taxCents),
      csvCell(r.paymentMethod),
      String(r.items.length),
      csvCell(r.note),
      csvCell(r.id),
      csvCell(r.createdAt),
    ].join(","),
  );
  return `\uFEFF${[CSV_HEADER.join(","), ...rows].map((line) => `${line}\r\n`).join("")}`;
}
