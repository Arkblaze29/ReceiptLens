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
