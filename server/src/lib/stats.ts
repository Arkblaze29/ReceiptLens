// Spending stats (plan Task 7). Money is summed exactly with BigInt; only SGD receipts with a total count.
import { CATEGORIES, type Category } from "../../../shared/categories.js";
import type { Receipt, Stats, StatsRange } from "../../../shared/types.js";
import { newestFirst } from "./store.js";
import { singaporeToday } from "./time.js";

export const STATS_RANGES: readonly StatsRange[] = ["this-month", "last-month", "all"];

const TOP_MERCHANTS = 5;
const RECENT = 5;

/** "YYYY-MM" of the receipt in Singapore: its date, or the Singapore date it was created. */
const monthOf = (r: Receipt) => (r.date ?? singaporeToday(new Date(r.createdAt))).slice(0, 7);

/** "YYYY-MM" for this month (0) or last month (1) in Singapore. */
function singaporeMonth(now: Date, monthsAgo: 0 | 1): string {
  const [y, m] = singaporeToday(now).split("-").map(Number) as [number, number];
  const month0 = m - 1 - monthsAgo;
  const year = month0 < 0 ? y - 1 : y;
  return `${year}-${String(((month0 % 12) + 12) % 12 + 1).padStart(2, "0")}`;
}

/** Exact BigInt → number; a sum outside the safe range is refused rather than rounded. */
function exact(b: bigint): number {
  if (b > BigInt(Number.MAX_SAFE_INTEGER) || b < -BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Spending totals are too large to add up exactly.");
  }
  return Number(b);
}

/** Merchant grouping key: case and spacing don't matter. */
const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

export function computeStats(receipts: Receipt[], range: StatsRange, now: Date): Stats {
  const month = range === "all" ? null : singaporeMonth(now, range === "this-month" ? 0 : 1);
  const inRange = receipts.filter((r) => month === null || monthOf(r) === month).sort(newestFirst);

  let total = 0n;
  let excludedNonSgd = 0;
  let missingTotal = 0;
  const byCategory = new Map<Category, bigint>();
  const merchants = new Map<string, { merchant: string; total: bigint; count: number }>();

  for (const r of inRange) {
    if (r.currency !== "SGD") {
      excludedNonSgd++;
      continue;
    }
    if (r.totalCents === null) {
      missingTotal++;
      continue;
    }
    const cents = BigInt(r.totalCents);
    total += cents;
    byCategory.set(r.category, (byCategory.get(r.category) ?? 0n) + cents);
    const name = r.merchant === null ? "" : tidy(r.merchant);
    if (name) {
      const key = name.toLowerCase();
      // inRange is newest first, so the first spelling seen is the newest.
      const m = merchants.get(key) ?? { merchant: name, total: 0n, count: 0 };
      m.total += cents;
      m.count++;
      merchants.set(key, m);
    }
  }

  return {
    range,
    totalCents: exact(total),
    count: inRange.length,
    byCategory: [...byCategory]
      .filter(([, cents]) => cents !== 0n)
      .map(([category, cents]) => ({ category, totalCents: exact(cents) }))
      .sort((a, b) => b.totalCents - a.totalCents || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category)),
    topMerchants: [...merchants.values()]
      .map((m) => ({ merchant: m.merchant, totalCents: exact(m.total), count: m.count }))
      .sort((a, b) => b.totalCents - a.totalCents || b.count - a.count || a.merchant.localeCompare(b.merchant))
      .slice(0, TOP_MERCHANTS),
    recent: structuredClone(inRange.slice(0, RECENT)),
    excludedNonSgd,
    missingTotal,
  };
}
