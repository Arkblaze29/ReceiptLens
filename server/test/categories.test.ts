import { describe, it, expect } from "vitest";
import { CATEGORIES, suggestCategory } from "../../shared/categories.js";

describe("CATEGORIES", () => {
  it("is exactly the agreed list, in order", () => {
    expect(CATEGORIES).toEqual(["Groceries", "Dining", "Transport", "Shopping", "Health", "Entertainment", "Other"]);
  });
});

describe("suggestCategory", () => {
  it.each([
    ["NTUC FairPrice Xtra", "Groceries"],
    ["Cold Storage Jelita", "Groceries"],
    ["GRAB*TRIP", "Transport"],
    ["ComfortDelGro Taxi", "Transport"],
    ["McDonald's Orchard", "Dining"],
    ["Ya Kun Kaya Toast", "Dining"],
    ["Guardian Pharmacy", "Health"],
    ["Golden Village Plaza", "Entertainment"],
    ["UNIQLO Bugis", "Shopping"],
  ] as const)("merchant %j → %s", (merchant, expected) => {
    expect(suggestCategory(merchant, [])).toBe(expected);
  });

  it("unknown merchant and no matching items → Other", () => {
    expect(suggestCategory(null, ["Big Mac"])).toBe("Other");
    expect(suggestCategory("Unknown Cafe", [])).toBe("Other");
  });

  it("matches whole words only (no substring false positives)", () => {
    expect(suggestCategory("Community Centre", [])).toBe("Other"); // contains "unity"
    expect(suggestCategory("Shellfish Bar", [])).toBe("Other"); // contains "shell"
  });

  it("falls back to item names when the merchant has no keyword", () => {
    expect(suggestCategory("Unknown Mart", ["Panadol pharmacy pack"])).toBe("Health");
  });

  it("merchant wins over items", () => {
    expect(suggestCategory("Giant Tampines", ["Netflix gift card"])).toBe("Groceries");
  });
});
