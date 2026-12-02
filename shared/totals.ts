import { formatCents } from "./money.js";
import type { LineItem, TotalsCheck } from "./types.js";

/**
 * Reconciles line items (including signed adjustment lines) with the printed total.
 * Order: unknown → items === total → items + tax === total → mismatch. No tolerance, no inferred adjustments.
 */
export function checkTotals(
  items: LineItem[],
  subtotalCents: number | null,
  taxCents: number | null,
  totalCents: number | null,
): TotalsCheck {
  const known = items.every((i) => i.totalCents !== null);
  const itemsSumCents = items.reduce((sum, i) => sum + (i.totalCents ?? 0), 0);
  const subtotalMatches = subtotalCents === null || !known ? null : itemsSumCents === subtotalCents;
  const subtotalNote = subtotalMatches === false ? " Items don't add up to the printed subtotal." : "";

  if (totalCents === null || items.length === 0 || !known) {
    const why =
      totalCents === null
        ? "No receipt total to check against."
        : items.length === 0
          ? "No line items to check."
          : "Some line items have no price.";
    return { itemsSumCents, totalCents, status: "unknown", basis: null, diffCents: null, subtotalMatches, note: why };
  }

  const fmt = (c: number) => formatCents(c);
  if (itemsSumCents === totalCents) {
    return {
      itemsSumCents, totalCents, status: "match", basis: "items", diffCents: 0, subtotalMatches,
      note: `Items add up to the receipt total of ${fmt(totalCents)}.${subtotalNote}`,
    };
  }
  if (taxCents !== null && itemsSumCents + taxCents === totalCents) {
    return {
      itemsSumCents, totalCents, status: "match", basis: "items+tax", diffCents: 0, subtotalMatches,
      note: `Items ${fmt(itemsSumCents)} + tax ${fmt(taxCents)} = receipt total ${fmt(totalCents)}.${subtotalNote}`,
    };
  }

  if (taxCents === null) {
    const diffCents = totalCents - itemsSumCents;
    return {
      itemsSumCents, totalCents, status: "mismatch", basis: "items", diffCents, subtotalMatches,
      note: `Items ${fmt(itemsSumCents)}, receipt total ${fmt(totalCents)} (off by ${fmt(Math.abs(diffCents))}).${subtotalNote}`,
    };
  }
  const diffCents = totalCents - itemsSumCents - taxCents;
  return {
    itemsSumCents, totalCents, status: "mismatch", basis: "items+tax", diffCents, subtotalMatches,
    note:
      `Items ${fmt(itemsSumCents)} + tax ${fmt(taxCents)} = ${fmt(itemsSumCents + taxCents)}, ` +
      `receipt total ${fmt(totalCents)} (off by ${fmt(Math.abs(diffCents))}).${subtotalNote}`,
  };
}
