import { describe, it, expect } from "vitest";
import { toCents, parseMoneyInput, parseOptionalMoneyInput, formatCents } from "../../shared/money.js";

describe("toCents", () => {
  it.each([
    ["12.34", 1234],
    ["S$12.30", 1230],
    ["$12.30", 1230],
    ["SGD 12.30", 1230],
    ["1,234.50", 123450],
    ["12", 1200],
    ["12.5", 1250],
    ["0.05", 5],
    ["-2.00", -200],
    ["2.00-", -200], // trailing-minus discount, as printed on some SG receipts
    ["  7.10  ", 710],
  ] as const)("%j → %d", (input, expected) => {
    expect(toCents(input)).toBe(expected);
  });

  it("accepts numbers by their decimal string form", () => {
    expect(toCents(12.3)).toBe(1230);
    expect(toCents(12)).toBe(1200);
    expect(toCents(0)).toBe(0);
  });

  it.each([
    ["12.345"], // more than 2 decimals: never rounded silently
    ["abc"],
    [""],
    ["12.3.4"],
    ["12,30"], // European decimal comma: ambiguous → null, never 1230
    ["1,23.00"], // bad thousands grouping
    ["--2"],
    ["1e3"],
  ])("%j → null", (input) => {
    expect(toCents(input)).toBeNull();
  });

  it("rejects float artefacts, non-finite numbers, null and undefined", () => {
    expect(toCents(0.1 + 0.2)).toBeNull();
    expect(toCents(Number.NaN)).toBeNull();
    expect(toCents(Number.POSITIVE_INFINITY)).toBeNull();
    expect(toCents(1e21)).toBeNull();
    expect(toCents(null)).toBeNull();
    expect(toCents(undefined)).toBeNull();
  });

  it("rejects amounts beyond safe integer cents", () => {
    expect(toCents("99999999999999999.00")).toBeNull();
  });

  // Review task-02 S1: only recognised currency notation is stripped, never arbitrary letters.
  it.each([["e3"], ["abc12.30"], ["NaN1.00"], ["x5"], ["US$5"], ["USD 5.00"], ["S 5"]])(
    "unrecognised prefix %j → null",
    (input) => {
      expect(toCents(input)).toBeNull();
    },
  );

  it.each([
    ["RM12.30", 1230],
    ["MYR 12.30", 1230],
    ["sgd12.30", 1230],
    ["s$12.30", 1230],
    ["-S$2.00", -200],
  ] as const)("recognised prefix %j → %d", (input, expected) => {
    expect(toCents(input)).toBe(expected);
  });
});

describe("form parsers reject unrecognised prefixes (review task-02 S1)", () => {
  it.each([["e3"], ["abc12.30"], ["NaN1.00"]])("%j is an error in both parsers", (s) => {
    expect(parseMoneyInput(s).ok).toBe(false);
    expect(parseOptionalMoneyInput(s).ok).toBe(false);
  });
});

describe("parseMoneyInput (required fields)", () => {
  it("empty → Required", () => {
    expect(parseMoneyInput("")).toEqual({ ok: false, message: "Required" });
    expect(parseMoneyInput("   ")).toEqual({ ok: false, message: "Required" });
  });
  it.each([["abc"], ["12.3.4"], ["12.345"]])("%j → not ok", (s) => {
    expect(parseMoneyInput(s).ok).toBe(false);
  });
  it("valid amounts → cents", () => {
    expect(parseMoneyInput("7.5")).toEqual({ ok: true, cents: 750 });
    expect(parseMoneyInput("-3")).toEqual({ ok: true, cents: -300 });
  });
});

describe("parseOptionalMoneyInput (optional fields)", () => {
  it("blank or whitespace → null", () => {
    expect(parseOptionalMoneyInput("")).toEqual({ ok: true, cents: null });
    expect(parseOptionalMoneyInput("  ")).toEqual({ ok: true, cents: null });
  });
  it("malformed non-empty → not ok", () => {
    expect(parseOptionalMoneyInput("abc").ok).toBe(false);
  });
  it("zero is a value, not blank", () => {
    expect(parseOptionalMoneyInput("0")).toEqual({ ok: true, cents: 0 });
  });
});

describe("formatCents", () => {
  it.each([
    [1234, "$12.34"],
    [-200, "-$2.00"],
    [5, "$0.05"],
    [0, "$0.00"],
    [123450, "$1,234.50"],
  ])("%d → %j", (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });
  it("non-SGD shows the currency code", () => {
    expect(formatCents(1234, "MYR")).toBe("MYR 12.34");
    expect(formatCents(-50, "MYR")).toBe("-MYR 0.50");
  });
  it("unknown currency (null) shows the bare amount, no symbol", () => {
    expect(formatCents(1234, null)).toBe("12.34");
    expect(formatCents(-123450, null)).toBe("-1,234.50");
  });
});
