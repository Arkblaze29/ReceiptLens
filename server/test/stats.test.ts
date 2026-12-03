import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { computeStats, STATS_RANGES } from "../src/lib/stats.js";
import { createStore } from "../src/lib/store.js";
import type { Receipt } from "../../shared/types.js";
import { SEED_PATH, baseDeps, input, tempDir } from "./helpers.js";

// 1 Jan 2027, 00:30 in Singapore (still 31 Dec in UTC).
const NEW_YEAR = new Date("2027-01-01T00:30:00+08:00");

let n = 0;
function receipt(over: Partial<Receipt> = {}): Receipt {
  n++;
  return {
    ...input(),
    id: `r${n}`,
    createdAt: `2026-12-15T0${n % 10}:00:00.000Z`,
    ...over,
  };
}

describe("computeStats", () => {
  it("this month vs last month at the year boundary, in Singapore time", () => {
    const jan1 = receipt({ date: "2027-01-01", totalCents: 100 });
    const dec31 = receipt({ date: "2026-12-31", totalCents: 200 });
    const dec1 = receipt({ date: "2026-12-01", totalCents: 400 });
    const nov30 = receipt({ date: "2026-11-30", totalCents: 800 });
    const all = [jan1, dec31, dec1, nov30];

    expect(computeStats(all, "this-month", NEW_YEAR)).toMatchObject({ totalCents: 100, count: 1 });
    expect(computeStats(all, "last-month", NEW_YEAR)).toMatchObject({ totalCents: 600, count: 2 });
    expect(computeStats(all, "all", NEW_YEAR)).toMatchObject({ totalCents: 1500, count: 4 });
  });

  it("an undated receipt uses the Singapore date of createdAt", () => {
    // 31 Dec 2026, 16:30 UTC = 1 Jan 2027, 00:30 in Singapore → this month.
    const r = receipt({ date: null, createdAt: "2026-12-31T16:30:00.000Z", totalCents: 300 });
    expect(computeStats([r], "this-month", NEW_YEAR)).toMatchObject({ totalCents: 300, count: 1 });
    expect(computeStats([r], "last-month", NEW_YEAR)).toMatchObject({ totalCents: 0, count: 0 });
  });

  it("a MYR receipt is counted in excludedNonSgd, never in the totals", () => {
    const sgd = receipt({ date: "2027-01-01", totalCents: 500, category: "Dining", merchant: "A" });
    const myr = receipt({ date: "2027-01-01", totalCents: 9900, currency: "MYR", category: "Dining", merchant: "A" });
    const s = computeStats([sgd, myr], "this-month", NEW_YEAR);
    expect(s).toMatchObject({ totalCents: 500, count: 2, excludedNonSgd: 1, missingTotal: 0 });
    expect(s.byCategory).toEqual([{ category: "Dining", totalCents: 500 }]);
    expect(s.topMerchants).toEqual([{ merchant: "A", totalCents: 500, count: 1 }]);
  });

  it("a receipt with no total: missingTotal 1, not summed anywhere, but counted and in recent", () => {
    const priced = receipt({ date: "2027-01-01", totalCents: 700, category: "Groceries", merchant: "Mart" });
    const blank = receipt({ date: "2027-01-01", totalCents: null, category: "Health", merchant: "Clinic" });
    const s = computeStats([priced, blank], "this-month", NEW_YEAR);
    expect(s).toMatchObject({ totalCents: 700, count: 2, missingTotal: 1, excludedNonSgd: 0 });
    expect(s.byCategory).toEqual([{ category: "Groceries", totalCents: 700 }]);
    expect(s.topMerchants.map((m) => m.merchant)).toEqual(["Mart"]);
    expect(s.recent.map((r) => r.id)).toContain(blank.id);
  });

  it("a non-SGD receipt with no total counts once, as non-SGD", () => {
    const r = receipt({ date: "2027-01-01", totalCents: null, currency: "MYR" });
    expect(computeStats([r], "this-month", NEW_YEAR)).toMatchObject({ count: 1, excludedNonSgd: 1, missingTotal: 0 });
  });

  it("an empty list → zeros and empty arrays", () => {
    expect(computeStats([], "all", NEW_YEAR)).toEqual({
      range: "all", totalCents: 0, count: 0, byCategory: [], topMerchants: [], recent: [], excludedNonSgd: 0, missingTotal: 0,
    });
  });

  it("groups merchants case- and space-insensitively, keeping the newest spelling", () => {
    const rs = [
      receipt({ date: "2026-12-01", merchant: "kopi corner", totalCents: 100 }),
      receipt({ date: "2026-12-20", merchant: "Kopi  Corner ", totalCents: 200 }),
      receipt({ date: "2026-12-10", merchant: "KOPI CORNER", totalCents: 300 }),
    ];
    expect(computeStats(rs, "all", NEW_YEAR).topMerchants).toEqual([{ merchant: "Kopi Corner", totalCents: 600, count: 3 }]);
  });

  it("top 5 merchants by total; receipts with no merchant are left out of the merchant list only", () => {
    const rs = [1, 2, 3, 4, 5, 6].map((i) => receipt({ date: "2026-12-01", merchant: `M${i}`, totalCents: i * 100 }));
    rs.push(receipt({ date: "2026-12-01", merchant: null, totalCents: 5000, category: "Other" }));
    const s = computeStats(rs, "all", NEW_YEAR);
    expect(s.topMerchants.map((m) => m.merchant)).toEqual(["M6", "M5", "M4", "M3", "M2"]);
    expect(s.totalCents).toBe(7100);
    expect(s.byCategory).toContainEqual({ category: "Other", totalCents: 5000 });
  });

  it("byCategory is sorted by total, high to low, and omits categories that add up to zero", () => {
    const rs = [
      receipt({ date: "2026-12-01", category: "Dining", totalCents: 300 }),
      receipt({ date: "2026-12-01", category: "Transport", totalCents: 900 }),
      receipt({ date: "2026-12-01", category: "Shopping", totalCents: 500 }),
      receipt({ date: "2026-12-01", category: "Shopping", totalCents: -500 }), // a refund
    ];
    expect(computeStats(rs, "all", NEW_YEAR).byCategory).toEqual([
      { category: "Transport", totalCents: 900 },
      { category: "Dining", totalCents: 300 },
    ]);
  });

  it("recent is the 5 newest in range, newest first (date, then createdAt)", () => {
    const rs = [3, 9, 1, 7, 5, 2].map((d) => receipt({ date: `2026-12-0${d}` }));
    const sameDay = receipt({ date: "2026-12-09", createdAt: "2026-12-31T00:00:00.000Z" });
    const s = computeStats([...rs, sameDay], "last-month", NEW_YEAR);
    expect(s.recent.map((r) => r.date)).toEqual(["2026-12-09", "2026-12-09", "2026-12-07", "2026-12-05", "2026-12-03"]);
    expect(s.recent[0]!.id).toBe(sameDay.id);
  });

  it("sums exactly and refuses a total too large to be exact", () => {
    const big = Number.MAX_SAFE_INTEGER;
    expect(computeStats([receipt({ totalCents: big }), receipt({ totalCents: -1 })], "all", NEW_YEAR).totalCents).toBe(big - 1);
    expect(() => computeStats([receipt({ totalCents: big }), receipt({ totalCents: 1 })], "all", NEW_YEAR)).toThrow(RangeError);
  });

  it("returns copies, so callers can't change the receipts", () => {
    const r = receipt({ date: "2026-12-01" });
    computeStats([r], "all", NEW_YEAR).recent[0]!.merchant = "changed";
    expect(r.merchant).toBe("Test Shop");
  });

  it("knows exactly three ranges", () => {
    expect(STATS_RANGES).toEqual(["this-month", "last-month", "all"]);
  });
});

describe("GET /api/stats", () => {
  async function setup() {
    const store = createStore(await tempDir(), SEED_PATH, { today: () => "2026-12-03" });
    return createApp(baseDeps({ store, now: () => new Date("2026-12-03T10:00:00+08:00") }));
  }

  it("this month over the seed: 2 receipts, 30.40 in total", async () => {
    const res = await request(await setup()).get("/api/stats?range=this-month");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ range: "this-month", count: 2, totalCents: 2180 + 920, excludedNonSgd: 0, missingTotal: 0 });
    expect(res.body.byCategory).toEqual([
      { category: "Groceries", totalCents: 2180 },
      { category: "Dining", totalCents: 920 },
    ]);
  });

  it.each(["last-month", "all"])("range=%s → 200", async (range) => {
    const res = await request(await setup()).get(`/api/stats?range=${range}`);
    expect(res.status).toBe(200);
    expect(res.body.range).toBe(range);
  });

  it.each(["", "?range=", "?range=week", "?range=THIS-MONTH", "?range=all&range=all", "?range[x]=all"])(
    "GET /api/stats%s → 400 VALIDATION_ERROR",
    async (query) => {
      const res = await request(await setup()).get(`/api/stats${query}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toEqual({
        code: "VALIDATION_ERROR",
        message: "range: must be one of this-month, last-month, all",
      });
    },
  );
});
