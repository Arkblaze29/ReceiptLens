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

/**
 * A saved receipt. Same fields as an Extraction, except the currency is required (the user picks it on the
 * verify form when the scan left it unclear) and the user's category, image and note are added.
 */
export interface Receipt extends Omit<Extraction, "currency"> {
  id: string;
  /** ISO timestamp; stats use it when `date` is null. */
  createdAt: string;
  currency: string;
  category: Category;
  /** The stored scan image `<uuid-v4>.<jpg|png|webp>`, or null for a manual entry. */
  imageId: string | null;
  note: string | null;
}

/** What the client sends to create or update a receipt. */
export type ReceiptInput = Omit<Receipt, "id" | "createdAt">;

export type StatsRange = "this-month" | "last-month" | "all";

/**
 * Spending summary for GET /api/stats. Months are Singapore calendar months, by `date` or else `createdAt`.
 * Every receipt in range is exactly one of: summed (SGD with a total), `excludedNonSgd`, or `missingTotal`
 * (SGD with no total). `count` and `recent` include all three; the sums include only the first.
 */
export interface Stats {
  range: StatsRange;
  totalCents: number;
  count: number;
  /** High to low; categories adding up to zero are left out. */
  byCategory: { category: Category; totalCents: number }[];
  /** Top 5 by total; grouped ignoring case and spacing; receipts with no merchant are left out. */
  topMerchants: { merchant: string; totalCents: number; count: number }[];
  /** The 5 newest receipts in range. */
  recent: Receipt[];
  excludedNonSgd: number;
  missingTotal: number;
}
