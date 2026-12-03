// Money helpers. Integer cents only: amounts are parsed as decimal strings, never via float maths.

const PLAIN = /^\d+(\.\d{1,2})?$/;
const GROUPED = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/; // strict thousands grouping, e.g. 1,234.50
// Only recognised notation is stripped: optional SGD/MYR/RM code, then optional S$ or $ (case-insensitive).
// Anything else (e.g. "e3", "abc12.30", "US$5") stays and fails validation → null (review task-02 S1).
const CURRENCY_PREFIX = /^(?:(?:SGD|MYR|RM)\s*)?(?:S\$|\$)?\s*/i;
const MAX_WHOLE_DIGITS = 13; // keeps whole*100 well inside Number.MAX_SAFE_INTEGER

/**
 * Converts a printed amount to integer cents, or null if it can't be read exactly.
 * Accepts: optional currency prefix, leading or trailing minus, thousands commas, ≤ 2 decimals.
 * Numbers are read via their decimal string form, so float artefacts like 0.1+0.2 → null.
 */
export function toCents(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" && !Number.isFinite(v)) return null;

  let s = String(v).trim();
  let negative = false;
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1).trimStart();
  } else if (s.endsWith("-")) {
    negative = true;
    s = s.slice(0, -1).trimEnd();
  }
  s = s.replace(CURRENCY_PREFIX, "");

  if (!PLAIN.test(s) && !GROUPED.test(s)) return null;
  const [whole = "", frac = ""] = s.replace(/,/g, "").split(".");
  if (whole.length > MAX_WHOLE_DIGITS) return null;

  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return negative && cents !== 0 ? -cents : cents;
}

export type MoneyInputResult = { ok: true; cents: number } | { ok: false; message: string };
export type OptionalMoneyInputResult = { ok: true; cents: number | null } | { ok: false; message: string };

const INVALID_MESSAGE = "Enter an amount like 12.34";

/** For required form fields: blank is an error. */
export function parseMoneyInput(s: string): MoneyInputResult {
  if (s.trim() === "") return { ok: false, message: "Required" };
  const cents = toCents(s);
  return cents === null ? { ok: false, message: INVALID_MESSAGE } : { ok: true, cents };
}

/** For optional form fields: blank means "not on the receipt" (null), never zero. */
export function parseOptionalMoneyInput(s: string): OptionalMoneyInputResult {
  if (s.trim() === "") return { ok: true, cents: null };
  return parseMoneyInput(s);
}

/** Display only: 1234 → "$12.34" (SGD), "MYR 12.34" for other currencies, "12.34" when the currency is unknown (null). */
export function formatCents(cents: number, currency: string | null = "SGD"): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const rest = String(abs % 100).padStart(2, "0");
  const prefix = currency === null ? "" : currency === "SGD" ? "$" : `${currency} `;
  return `${sign}${prefix}${dollars}.${rest}`;
}
