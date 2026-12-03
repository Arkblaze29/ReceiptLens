import { formatCents } from "./money.js";
import type { LineItem, TotalsCheck } from "./types.js";

const MAX = BigInt(Number.MAX_SAFE_INTEGER);
const MIN = -MAX;
/** Converts an exact BigInt result back to number only if it is a safe integer; otherwise null. */
const toSafe = (b: bigint): number | null => (b >= MIN && b <= MAX ? Number(b) : null);

/**
 * Lines printed after the subtotal on Singapore receipts (service charge, cash rounding). When they come
 * last in the items, the printed subtotal is compared with the items before them too (Task 5 live scans).
 * The whole name must be the adjustment label ("SVC CHG 10%", "10% Service Charge", "Rounding Adj."):
 * a product that merely contains the word is merchandise (Codex task-05 S3).
 */
const AFTER_SUBTOTAL =
  /^\s*(?:(?:\d+(?:\.\d+)?\s*%\s*)?(?:service\s*charge|svc\.?\s*chg\.?)(?:\s*\(?\s*\d+(?:\.\d+)?\s*%\s*\)?)?|(?:cash\s+)?rounding(?:\s*adj(?:ustment|\.)?)?)\s*:?\s*$/i;

const TOO_LARGE = "Amounts are too large or not whole cents, so they can't be checked exactly.";

/**
 * Reconciles line items (including signed adjustment lines) with the printed total.
 * Order: unknown → items === total → items + tax === total → mismatch. No tolerance, no inferred adjustments.
 * All arithmetic is exact (BigInt); any input or intermediate outside the safe-integer range gives
 * `unknown` — never a match from rounded numbers (review task-02 S2).
 * `currency` only changes how amounts are written in the note (review task-02 N1); nothing is converted.
 * null (currency unclear, the user picks it) → bare amounts with no symbol.
 */
export function checkTotals(
  items: LineItem[],
  subtotalCents: number | null,
  taxCents: number | null,
  totalCents: number | null,
  currency: string | null = "SGD",
): TotalsCheck {
  const unknown = (itemsSumCents: number, subtotalMatches: boolean | null, note: string): TotalsCheck => ({
    itemsSumCents, totalCents, status: "unknown", basis: null, diffCents: null, subtotalMatches, note,
  });

  const present = [...items.map((i) => i.totalCents), subtotalCents, taxCents, totalCents].filter(
    (c): c is number => c !== null,
  );
  if (!present.every(Number.isSafeInteger)) return unknown(0, null, TOO_LARGE);

  const known = items.every((i) => i.totalCents !== null);
  const sumB = items.reduce((s, i) => s + BigInt(i.totalCents ?? 0), 0n);
  const itemsSumCents = toSafe(sumB);
  if (itemsSumCents === null) return unknown(0, null, TOO_LARGE);

  let beforeAdjustments = items.length;
  while (beforeAdjustments > 0 && AFTER_SUBTOTAL.test(items[beforeAdjustments - 1]!.name ?? "")) beforeAdjustments--;
  const sumBeforeB = items.slice(0, beforeAdjustments).reduce((s, i) => s + BigInt(i.totalCents ?? 0), 0n);
  const subtotalMatches =
    subtotalCents === null || !known
      ? null
      : sumB === BigInt(subtotalCents) || sumBeforeB === BigInt(subtotalCents);
  const subtotalNote = subtotalMatches === false ? " Items don't add up to the printed subtotal." : "";

  if (totalCents === null || items.length === 0 || !known) {
    const why =
      totalCents === null
        ? "No receipt total to check against."
        : items.length === 0
          ? "No line items to check."
          : "Some line items have no price.";
    return unknown(itemsSumCents, subtotalMatches, why);
  }

  const totalB = BigInt(totalCents);
  const fmt = (c: number) => formatCents(c, currency);

  if (sumB === totalB) {
    return {
      itemsSumCents, totalCents, status: "match", basis: "items", diffCents: 0, subtotalMatches,
      note: `Items add up to the receipt total of ${fmt(totalCents)}.${subtotalNote}`,
    };
  }

  if (taxCents === null) {
    const diffCents = toSafe(totalB - sumB);
    if (diffCents === null) return unknown(itemsSumCents, subtotalMatches, TOO_LARGE);
    return {
      itemsSumCents, totalCents, status: "mismatch", basis: "items", diffCents, subtotalMatches,
      note: `Items ${fmt(itemsSumCents)}, receipt total ${fmt(totalCents)} (off by ${fmt(Math.abs(diffCents))}).${subtotalNote}`,
    };
  }

  const withTax = toSafe(sumB + BigInt(taxCents));
  if (withTax === null) return unknown(itemsSumCents, subtotalMatches, TOO_LARGE);
  if (withTax === totalCents) {
    return {
      itemsSumCents, totalCents, status: "match", basis: "items+tax", diffCents: 0, subtotalMatches,
      note: `Items ${fmt(itemsSumCents)} + tax ${fmt(taxCents)} = receipt total ${fmt(totalCents)}.${subtotalNote}`,
    };
  }
  const diffCents = toSafe(totalB - BigInt(withTax));
  if (diffCents === null) return unknown(itemsSumCents, subtotalMatches, TOO_LARGE);
  return {
    itemsSumCents, totalCents, status: "mismatch", basis: "items+tax", diffCents, subtotalMatches,
    note:
      `Items ${fmt(itemsSumCents)} + tax ${fmt(taxCents)} = ${fmt(withTax)}, ` +
      `receipt total ${fmt(totalCents)} (off by ${fmt(Math.abs(diffCents))}).${subtotalNote}`,
  };
}
