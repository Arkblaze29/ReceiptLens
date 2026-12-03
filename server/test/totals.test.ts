import { describe, it, expect } from "vitest";
import { checkTotals } from "../../shared/totals.js";
import type { LineItem } from "../../shared/types.js";

const item = (totalCents: number | null, name = "item"): LineItem => ({
  name,
  quantity: null,
  unitPriceCents: null,
  totalCents,
});

describe("checkTotals", () => {
  it("items equal total, no tax → match/items", () => {
    const r = checkTotals([item(500), item(700)], null, null, 1200);
    expect(r).toMatchObject({ status: "match", basis: "items", itemsSumCents: 1200, diffCents: 0 });
  });

  it("items + tax equal total → match/items+tax", () => {
    expect(checkTotals([item(1000)], null, 90, 1090)).toMatchObject({ status: "match", basis: "items+tax" });
  });

  it("GST-inclusive: items equal total even though tax is printed → match/items", () => {
    expect(checkTotals([item(1000)], null, 90, 1000)).toMatchObject({ status: "match", basis: "items" });
  });

  it("no tax and items short of total → mismatch on items basis", () => {
    const r = checkTotals([item(1000)], null, null, 1500);
    expect(r).toMatchObject({ status: "mismatch", basis: "items", diffCents: 500 });
    expect(r.note).toContain("$15.00");
    expect(r.note).toContain("$5.00");
  });

  it.each([
    ["total is null", [item(1000)], null],
    ["an item total is null", [item(1000), item(null)], 1000],
    ["there are no items", [], 1000],
  ] as const)("unknown when %s", (_why, items, total) => {
    expect(checkTotals([...items], null, null, total)).toMatchObject({
      status: "unknown",
      basis: null,
      diffCents: null,
    });
  });

  it("service charge as a line item reconciles", () => {
    const items = [item(10000, "Food"), item(1000, "Service charge")];
    expect(checkTotals(items, null, 990, 11990)).toMatchObject({ status: "match", basis: "items+tax" });
  });

  it("missing service-charge line → mismatch of exactly the service charge", () => {
    const r = checkTotals([item(10000, "Food")], null, 990, 11990);
    expect(r).toMatchObject({ status: "mismatch", basis: "items+tax", diffCents: 1000 });
    expect(r.note).toContain("tax");
  });

  it("discount as a negative line item reconciles", () => {
    const items = [item(2000, "Groceries"), item(-300, "Member discount")];
    expect(checkTotals(items, null, null, 1700)).toMatchObject({ status: "match", itemsSumCents: 1700 });
  });

  it("cash rounding as a negative line item reconciles", () => {
    const items = [item(1003, "Groceries"), item(-3, "Rounding")];
    expect(checkTotals(items, null, null, 1000)).toMatchObject({ status: "match" });
  });

  it("contradictory subtotal is reported but does not change status", () => {
    const r = checkTotals([item(1000)], 1200, 90, 1090);
    expect(r).toMatchObject({ status: "match", basis: "items+tax", subtotalMatches: false });
    expect(r.note.toLowerCase()).toContain("subtotal");
  });

  it("subtotalMatches is null without a subtotal and true when it agrees", () => {
    expect(checkTotals([item(1000)], null, null, 1000).subtotalMatches).toBeNull();
    expect(checkTotals([item(1000)], 1000, 90, 1090).subtotalMatches).toBe(true);
  });

  it("never applies a tolerance: off by one cent is a mismatch", () => {
    expect(checkTotals([item(1000)], null, null, 1001)).toMatchObject({ status: "mismatch", diffCents: 1 });
  });
});

// Review task-02 S2: aggregate arithmetic must be exact; an unsafe intermediate must never produce a false match.
describe("checkTotals exact arithmetic", () => {
  const M = 999_999_999_999_999; // toCents("9999999999999.99"): safe on its own
  const big = [...Array(11).fill(M), ...Array(11).fill(-M), 100];

  it("Codex counterexample: large lines that cancel still sum exactly (100), so total 98 is a mismatch", () => {
    const r = checkTotals(big.map((c) => item(c)), null, null, 98);
    expect(r).toMatchObject({ status: "mismatch", itemsSumCents: 100, diffCents: -2 });
  });

  it("result does not depend on line order", () => {
    const orders = [big, [...big].reverse(), [100, ...big.slice(0, 22).sort((a, b) => a - b)]];
    for (const order of orders) {
      expect(checkTotals(order.map((c) => item(c)), null, null, 100)).toMatchObject({
        status: "match",
        itemsSumCents: 100,
      });
    }
  });

  it("items sum beyond the safe range → unknown, never match", () => {
    const r = checkTotals([item(Number.MAX_SAFE_INTEGER), item(1)], null, null, Number.MAX_SAFE_INTEGER);
    expect(r.status).toBe("unknown");
    expect(r.note).toMatch(/too large/i);
  });

  it("items + tax beyond the safe range → unknown, never match", () => {
    // items ≠ total, so the items+tax comparison is reached, and items + tax exceeds the safe range.
    const r = checkTotals([item(Number.MAX_SAFE_INTEGER)], null, 1, Number.MAX_SAFE_INTEGER - 1);
    expect(r.status).toBe("unknown");
  });

  it("difference beyond the safe range → unknown", () => {
    const r = checkTotals([item(-Number.MAX_SAFE_INTEGER)], null, null, Number.MAX_SAFE_INTEGER);
    expect(r.status).toBe("unknown");
  });

  it("a non-integer or unsafe input amount → unknown (never rounded into a match)", () => {
    expect(checkTotals([item(12.5)], null, null, 12.5).status).toBe("unknown");
    expect(checkTotals([item(1000)], null, 0.5, 1000.5).status).toBe("unknown");
    expect(checkTotals([item(2 ** 53)], null, null, 2 ** 53).status).toBe("unknown");
  });

  it("exactly at the safe boundary still works", () => {
    const r = checkTotals([item(Number.MAX_SAFE_INTEGER - 1), item(1)], null, null, Number.MAX_SAFE_INTEGER);
    expect(r).toMatchObject({ status: "match", itemsSumCents: Number.MAX_SAFE_INTEGER });
  });
});

describe("checkTotals currency in notes (review task-02 N1)", () => {
  it("MYR match note uses MYR, no $", () => {
    const r = checkTotals([item(500), item(700)], null, null, 1200, "MYR");
    expect(r).toMatchObject({ status: "match", itemsSumCents: 1200, totalCents: 1200 });
    expect(r.note).toContain("MYR 12.00");
    expect(r.note).not.toContain("$");
  });

  it("MYR items+tax match note uses MYR, no $", () => {
    const r = checkTotals([item(1000)], null, 90, 1090, "MYR");
    expect(r).toMatchObject({ status: "match", basis: "items+tax" });
    expect(r.note).toContain("MYR 0.90");
    expect(r.note).not.toContain("$");
  });

  it("MYR mismatch notes use MYR, amounts unchanged", () => {
    const noTax = checkTotals([item(1000)], null, null, 1200, "MYR");
    expect(noTax).toMatchObject({ status: "mismatch", diffCents: 200 });
    expect(noTax.note).toContain("MYR 12.00");
    expect(noTax.note).toContain("MYR 2.00");
    expect(noTax.note).not.toContain("$");
    const withTax = checkTotals([item(1000)], null, 90, 1200, "MYR");
    expect(withTax).toMatchObject({ status: "mismatch", basis: "items+tax", diffCents: 110 });
    expect(withTax.note).toContain("MYR 10.90");
    expect(withTax.note).not.toContain("$");
  });

  it("defaults to SGD", () => {
    expect(checkTotals([item(1200)], null, null, 1200).note).toContain("$12.00");
    expect(checkTotals([item(1200)], null, null, 1200, "SGD").note).toContain("$12.00");
  });
});

describe("checkTotals with an unknown currency (user still has to pick it)", () => {
  it("notes show bare amounts, never $ or SGD", () => {
    const match = checkTotals([item(1200)], null, null, 1200, null);
    expect(match.note).toContain("12.00");
    expect(match.note).not.toMatch(/\$|SGD|null/);
    const mismatch = checkTotals([item(1000)], null, 90, 1200, null);
    expect(mismatch).toMatchObject({ status: "mismatch", diffCents: 110 });
    expect(mismatch.note).toContain("10.90");
    expect(mismatch.note).not.toMatch(/\$|SGD|null/);
  });
});

describe("subtotalMatches with service charge or rounding after the subtotal (Task 5 live scans)", () => {
  const named = (name: string, totalCents: number): LineItem => ({ name, quantity: null, unitPriceCents: null, totalCents });

  it.each(["SVC CHG 10%", "10% Service Charge", "Service charge", "Svc Chg"])(
    "food + %j: printed subtotal before the service charge counts as matching",
    (svc) => {
      const r = checkTotals([item(9810), named(svc, 981)], 9810, 971, 11762);
      expect(r).toMatchObject({ status: "match", basis: "items+tax", subtotalMatches: true });
      expect(r.note).not.toMatch(/subtotal/i);
    },
  );

  it("rounding printed after the subtotal also counts as matching", () => {
    const r = checkTotals([item(1003), named("Rounding", -3)], 1003, null, 1000);
    expect(r).toMatchObject({ status: "match", subtotalMatches: true });
  });

  it("the subtotal still mismatches when excluding those lines doesn't explain it", () => {
    const r = checkTotals([item(9000), named("SVC CHG 10%", 900)], 9810, null, 9900);
    expect(r.subtotalMatches).toBe(false);
    expect(r.note).toMatch(/subtotal/i);
  });

  it.each(["Svc. Chg. 10%", "Service Charge (10%)", "Cash Rounding", "Rounding Adj."])(
    "the full adjustment label %j is recognised",
    (label) => {
      const r = checkTotals([item(1000), named(label, 100)], 1000, null, 1100);
      expect(r.subtotalMatches).toBe(true);
    },
  );

  // Codex task-05 S3: a product that merely contains "rounding" is merchandise, not an adjustment.
  it.each(["Rounding decimals workbook", "Service charge waiver card", "Pre-rounding ruler"])(
    "a product named %j keeps the subtotal mismatch",
    (name) => {
      const r = checkTotals([named("Stationery", 1000), named(name, 500)], 1000, null, 1500);
      expect(r).toMatchObject({ status: "match", subtotalMatches: false });
      expect(r.note).toMatch(/subtotal/i);
    },
  );

  it("only trailing adjustment lines are excluded, not a service charge in the middle", () => {
    const r = checkTotals([item(500), named("Service charge", 50), item(500)], 1000, null, 1050);
    expect(r.subtotalMatches).toBe(false);
  });
});
