// Types shared by client and server. Money is always integer cents.
import type { Category } from "./categories.js";
export type { Category };

/** Every API error response has this shape. */
export interface ApiError {
  error: { code: string; message: string };
}

/**
 * One receipt line. Printed adjustments (service charge, discounts, rounding) are line items too,
 * signed (discounts/rounding-down negative). Subtotal, tax and total lines are never items.
 */
export interface LineItem {
  name: string | null;
  quantity: number | null;
  unitPriceCents: number | null;
  totalCents: number | null;
}

/** Result of reconciling line items against the printed total. Never applies a tolerance. */
export interface TotalsCheck {
  itemsSumCents: number;
  totalCents: number | null;
  status: "match" | "mismatch" | "unknown";
  /** Which comparison decided the status: items alone, or items + printed tax. */
  basis: "items" | "items+tax" | null;
  /** total − items − (tax if basis is items+tax); null when status is unknown. */
  diffCents: number | null;
  /**
   * Informational only: null without a printed subtotal or when any item total is unknown. Never changes `status`.
   * True if the subtotal equals all items, or the items before trailing service-charge/rounding lines.
   */
  subtotalMatches: boolean | null;
  /** Human-readable explanation for the verify screen. */
  note: string;
}

/** What Gemini read from a receipt, after server-side normalising. Unreadable fields are null, never guessed. */
export interface Extraction {
  merchant: string | null;
  /** YYYY-MM-DD, or null if missing or not a real date. */
  date: string | null;
  /**
   * ISO 4217 code; "SGD" when the receipt doesn't show one. null when a currency is shown but unclear:
   * the user must pick it on the verify form before saving (Shang, 3 Dec). Amounts are never converted.
   */
  currency: string | null;
  items: LineItem[];
  subtotalCents: number | null;
  taxCents: number | null;
  totalCents: number | null;
  paymentMethod: string | null;
}

/** Response of POST /api/scan. Nothing is saved as a receipt until the user confirms it. */
export interface ScanResult {
  extraction: Extraction;
  totalsCheck: TotalsCheck;
  warnings: string[];
  suggestedCategory: Category;
  /** Server-generated stored filename `<uuid-v4>.<jpg|png|webp>`. */
  imageId: string;
}
