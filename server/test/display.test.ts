// Display helpers for the receipts list, detail and dashboard (client/src/lib/display.ts). Pure, no React or DOM,
// so they are tested here with the other pure client logic.
import { describe, it, expect } from "vitest";
import { amountText, barPercent, formatDay, receiptsCount, uncountedNotes } from "../../client/src/lib/display.ts";

describe("formatDay", () => {
  it("reads the stored calendar date as written, with no time-zone shift", () => {
    expect(formatDay("2026-12-03")).toBe("3 Dec 2026");
    expect(formatDay("2027-01-31")).toBe("31 Jan 2027");
  });

  it("anything that isn't YYYY-MM-DD is shown as it is, never guessed", () => {
    expect(formatDay("03/12/2026")).toBe("03/12/2026");
    expect(formatDay("2026-13-01")).toBe("2026-13-01");
  });
});

describe("amountText", () => {
  it('a blank total reads "No total", never $0.00', () => {
    expect(amountText(null, "SGD")).toBe("No total");
  });

  it("formats exact cents in the receipt's own currency, never converted", () => {
    expect(amountText(0, "SGD")).toBe("$0.00");
    expect(amountText(123450, "SGD")).toBe("$1,234.50");
    expect(amountText(1500, "MYR")).toBe("MYR 15.00");
    expect(amountText(-200, "SGD")).toBe("-$2.00");
  });
});

describe("barPercent", () => {
  it("scales against the largest category", () => {
    expect(barPercent(500, 1000)).toBe(50);
    expect(barPercent(1000, 1000)).toBe(100);
  });

  it("a negative or zero amount, or no positive maximum, draws no bar", () => {
    expect(barPercent(-300, 1000)).toBe(0);
    expect(barPercent(0, 1000)).toBe(0);
    expect(barPercent(500, 0)).toBe(0);
    expect(barPercent(500, -10)).toBe(0);
  });

  it("never draws past the track", () => {
    expect(barPercent(2000, 1000)).toBe(100);
  });
});

describe("receiptsCount", () => {
  it("singular and plural", () => {
    expect(receiptsCount(0)).toBe("0 receipts");
    expect(receiptsCount(1)).toBe("1 receipt");
    expect(receiptsCount(2)).toBe("2 receipts");
  });
});

describe("uncountedNotes (why a receipt isn't in the totals)", () => {
  it("nothing to say when every receipt is counted", () => {
    expect(uncountedNotes({ excludedNonSgd: 0, missingTotal: 0 })).toEqual([]);
  });

  it("names receipts in other currencies and receipts with no total, singular", () => {
    expect(uncountedNotes({ excludedNonSgd: 1, missingTotal: 1 })).toEqual([
      "1 receipt in another currency isn't counted. Amounts are never converted to SGD.",
      "1 receipt has no total and isn't counted.",
    ]);
  });

  it("plural", () => {
    expect(uncountedNotes({ excludedNonSgd: 3, missingTotal: 2 })).toEqual([
      "3 receipts in other currencies aren't counted. Amounts are never converted to SGD.",
      "2 receipts have no total and aren't counted.",
    ]);
  });

  it("only the reason that applies", () => {
    expect(uncountedNotes({ excludedNonSgd: 0, missingTotal: 4 })).toEqual(["4 receipts have no total and aren't counted."]);
  });
});
