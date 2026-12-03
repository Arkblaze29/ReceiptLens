// The verify/edit form's pure logic lives in the client (client/src/lib/receiptForm.ts). The client has no test
// runner, so it is tested here; the module imports only shared/ code, no React or DOM.
import { describe, it, expect } from "vitest";
import {
  MAX_ITEMS,
  blankItem,
  centsText,
  checkDraft,
  draftFromReceipt,
  draftFromScan,
  emptyDraft,
  groupWarnings,
  quantityText,
  withoutUnpricedItems,
  type ReceiptDraft,
} from "../../client/src/lib/receiptForm.ts";
import type { Receipt, ScanResult } from "../../shared/types.js";
import { receiptInputSchema } from "../src/lib/validate.js";

const scan = (over: Partial<ScanResult["extraction"]> = {}): ScanResult => ({
  extraction: {
    merchant: "Greenleaf Mart",
    date: "2026-11-28",
    currency: "SGD",
    items: [
      { name: "Bread", quantity: 1, unitPriceCents: 320, totalCents: 320 },
      { name: "Discount", quantity: null, unitPriceCents: null, totalCents: -50 },
    ],
    subtotalCents: null,
    taxCents: null,
    totalCents: 270,
    paymentMethod: "Cash",
    ...over,
  },
  totalsCheck: { itemsSumCents: 270, totalCents: 270, status: "match", basis: "items", diffCents: 0, subtotalMatches: null, note: "" },
  warnings: [],
  suggestedCategory: "Groceries",
  imageId: "0b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png",
});

const edit = (d: ReceiptDraft, over: Partial<ReceiptDraft>): ReceiptDraft => ({ ...d, ...over });
const setItem = (d: ReceiptDraft, i: number, over: Partial<ReceiptDraft["items"][number]>) =>
  edit(d, { items: d.items.map((it, j) => (j === i ? { ...it, ...over } : it)) });

describe("centsText", () => {
  it.each([
    [0, "0.00"], [5, "0.05"], [320, "3.20"], [-50, "-0.50"], [123456, "1234.56"], [null, ""],
  ])("%s → %j", (c, s) => expect(centsText(c)).toBe(s));
});

describe("draftFromScan → checkDraft", () => {
  it("an unchanged good scan becomes exactly the scanned ReceiptInput, which the server accepts", () => {
    const r = checkDraft(draftFromScan(scan()));
    expect(r.errors).toEqual({});
    expect(r.input).toEqual({
      merchant: "Greenleaf Mart", date: "2026-11-28", currency: "SGD",
      items: [
        { name: "Bread", quantity: 1, unitPriceCents: 320, totalCents: 320 },
        { name: "Discount", quantity: null, unitPriceCents: null, totalCents: -50 },
      ],
      subtotalCents: null, taxCents: null, totalCents: 270, paymentMethod: "Cash",
      category: "Groceries", imageId: "0b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png", note: null,
    });
    expect(receiptInputSchema.safeParse(r.input).success).toBe(true);
    expect(r.totals.status).toBe("match");
  });

  it("an unclear scanned currency (null) is blank and blocks saving until chosen (carried from task-03)", () => {
    const d = draftFromScan(scan({ currency: null }));
    expect(d.currency).toBe("");
    const r = checkDraft(d);
    expect(r.errors.currency).toBe("Choose the receipt's currency");
    expect(r.input).toBeNull();
    expect(checkDraft(edit(d, { currency: " myr " })).input?.currency).toBe("MYR");
  });

  it.each(["S$", "SG", "SGDX", "12"])("currency %j is rejected", (c) => {
    expect(checkDraft(edit(draftFromScan(scan()), { currency: c })).errors.currency).toBeDefined();
  });

  it("a scanned item with no price is shown blank and must be filled or deleted", () => {
    const d = draftFromScan(scan({ items: [{ name: "**SKIP**", quantity: null, unitPriceCents: null, totalCents: null }] }));
    expect(d.items[0]!.total).toBe("");
    const r = checkDraft(d);
    expect(r.errors["items.0.total"]).toBe("Required");
    expect(r.input).toBeNull();
    expect(checkDraft(edit(d, { items: [] })).input).not.toBeNull();
  });

  it("'abc' in a price → inline error, no input (Save disabled)", () => {
    const r = checkDraft(setItem(draftFromScan(scan()), 0, { total: "abc" }));
    expect(r.errors["items.0.total"]).toBe("Enter an amount like 12.34");
    expect(r.input).toBeNull();
    expect(r.totals.status).toBe("unknown");
  });

  it("blank tax, subtotal, total and unit price save as null, never 0", () => {
    const d = setItem(edit(draftFromScan(scan()), { tax: "", subtotal: "", total: "" }), 0, { unitPrice: "" });
    const r = checkDraft(d);
    expect(r.errors).toEqual({});
    expect(r.input).toMatchObject({ taxCents: null, subtotalCents: null, totalCents: null });
    expect(r.input!.items[0]!.unitPriceCents).toBeNull();
    expect(r.blankTotal).toBe(true);
  });

  it("editing a price updates the live totals check", () => {
    const d = setItem(draftFromScan(scan()), 0, { total: "4.20" });
    expect(checkDraft(d).totals).toMatchObject({ status: "mismatch", diffCents: -100 });
  });

  it.each([
    ["merchant", { merchant: "  " }, "merchant", null],
    ["payment method", { paymentMethod: "" }, "paymentMethod", null],
    ["note", { note: " lunch " }, "note", "lunch"],
  ])("blank or padded %s is trimmed (blank → null)", (_l, over, key, value) => {
    const r = checkDraft(edit(draftFromScan(scan()), over as Partial<ReceiptDraft>));
    expect((r.input as unknown as Record<string, unknown>)[key]).toBe(value);
  });

  it.each([
    [{ date: "2026-02-30" }, "date"],
    [{ date: "28/11/2026" }, "date"],
    [{ merchant: "A".repeat(201) }, "merchant"],
    [{ note: "A".repeat(1001) }, "note"],
    [{ tax: "1.2.3" }, "tax"],
  ])("%j → error on %s", (over, key) => {
    const r = checkDraft(edit(draftFromScan(scan()), over as Partial<ReceiptDraft>));
    expect(r.errors[key]).toBeDefined();
    expect(r.input).toBeNull();
  });

  it.each(["0", "-1", "abc", "1e3"])("quantity %j is rejected", (q) => {
    expect(checkDraft(setItem(draftFromScan(scan()), 0, { quantity: q })).errors["items.0.quantity"]).toBeDefined();
  });

  it("quantity '1.5' and blank are fine", () => {
    expect(checkDraft(setItem(draftFromScan(scan()), 0, { quantity: "1.5" })).input!.items[0]!.quantity).toBe(1.5);
    expect(checkDraft(setItem(draftFromScan(scan()), 0, { quantity: "" })).input!.items[0]!.quantity).toBeNull();
  });

  it(`more than ${MAX_ITEMS} rows → error`, () => {
    const d = edit(draftFromScan(scan()), { items: Array.from({ length: MAX_ITEMS + 1 }, () => ({ ...blankItem(), total: "1" })) });
    expect(checkDraft(d).errors.items).toBeDefined();
  });

  it("a merchant containing HTML is kept as plain text (React renders it literally)", () => {
    expect(checkDraft(edit(draftFromScan(scan()), { merchant: "<b>x</b>" })).input!.merchant).toBe("<b>x</b>");
  });
});

describe("emptyDraft (enter manually)", () => {
  it("starts SGD, Other, no image, one blank row that needs a price", () => {
    const d = emptyDraft();
    expect(d).toMatchObject({ currency: "SGD", category: "Other", imageId: null });
    expect(d.items).toHaveLength(1);
    expect(checkDraft(d).errors["items.0.total"]).toBe("Required");
  });

  it("item rows get distinct keys", () => {
    expect(blankItem().key).not.toBe(blankItem().key);
  });
});

describe("withoutUnpricedItems (one tap instead of one Remove per row)", () => {
  it("drops rows whose amount is blank or spaces, keeps everything else", () => {
    const d = emptyDraft();
    const priced = { ...blankItem(), name: "Tea", total: "1.20" };
    const bad = { ...blankItem(), name: "Odd", total: "abc" };
    const spaces = { ...blankItem(), name: "**SKIP**", total: "  " };
    const out = withoutUnpricedItems({ ...d, items: [d.items[0], priced, spaces, bad] });
    expect(out.items.map((i) => i.name)).toEqual(["Tea", "Odd"]);
    expect(out.merchant).toBe(d.merchant);
  });

  it("keeps a typed but invalid amount for the user to fix rather than deleting it", () => {
    const d = { ...emptyDraft(), items: [{ ...blankItem(), total: "abc" }] };
    expect(withoutUnpricedItems(d).items).toHaveLength(1);
  });
});

describe("groupWarnings", () => {
  it("collapses repeats with a count, in first-seen order", () => {
    expect(groupWarnings(["a", "b", "a", "a"])).toEqual(["a (×3)", "b"]);
  });

  it("leaves unique warnings unchanged", () => {
    expect(groupWarnings(["x", "y"])).toEqual(["x", "y"]);
    expect(groupWarnings([])).toEqual([]);
  });
});

describe("quantity overflow (review task-08 S2)", () => {
  const withQty = (quantity: string): ReceiptDraft => ({
    ...emptyDraft(),
    items: [{ ...blankItem(), quantity, total: "1.00" }],
  });

  it("a quantity too large to be a finite number is marked and blocks Save", () => {
    const c = checkDraft(withQty("9".repeat(400)));
    expect(c.errors["items.0.quantity"]).toBe("Enter a number above 0");
    expect(c.input).toBeNull();
  });

  it("valid fractional and blank quantities still pass", () => {
    expect(checkDraft(withQty("0.5")).input?.items[0].quantity).toBe(0.5);
    expect(checkDraft(withQty("")).input?.items[0].quantity).toBeNull();
  });
});

describe("draftFromReceipt (edit a saved receipt, Task 9)", () => {
  const saved: Receipt = {
    id: "r1",
    createdAt: "2026-12-01T02:00:00.000Z",
    merchant: "Kopi Corner (Demo)",
    date: "2026-12-02",
    currency: "MYR",
    items: [
      { name: "Kopi C", quantity: 2, unitPriceCents: 180, totalCents: 360 },
      { name: null, quantity: null, unitPriceCents: null, totalCents: -5 },
    ],
    subtotalCents: null,
    taxCents: 0,
    totalCents: null,
    paymentMethod: null,
    category: "Dining",
    imageId: "0b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png",
    note: "Fictional",
  };
  const { id: _id, createdAt: _createdAt, ...asInput } = saved;

  it("saving an unchanged edit sends back exactly what was stored, nulls and zero kept apart", () => {
    const c = checkDraft(draftFromReceipt(saved));
    expect(c.errors).toEqual({});
    expect(c.input).toEqual(asInput);
  });

  it("keeps the saved category, currency, note and photo instead of re-suggesting", () => {
    expect(draftFromReceipt(saved)).toMatchObject({ category: "Dining", currency: "MYR", note: "Fictional", imageId: saved.imageId });
  });

  it("a receipt saved without a total still shows the blank-total hint", () => {
    expect(checkDraft(draftFromReceipt(saved)).blankTotal).toBe(true);
  });

  it("the stored fields pass the server's own validation after the round trip", () => {
    expect(receiptInputSchema.safeParse(checkDraft(draftFromReceipt(saved)).input).success).toBe(true);
  });
});

describe("saved quantities survive the edit round trip (review task-09 S2)", () => {
  const withQuantity = (quantity: number): Receipt => ({
    id: "r1",
    createdAt: "2026-12-01T02:00:00.000Z",
    merchant: null,
    date: null,
    currency: "SGD",
    items: [{ name: null, quantity, unitPriceCents: null, totalCents: 100 }],
    subtotalCents: null,
    taxCents: null,
    totalCents: null,
    paymentMethod: null,
    category: "Other",
    imageId: null,
    note: null,
  });

  // String() switches to exponent notation below 1e-6 and from 1e21; these sit on and past both edges.
  const boundaries = [1e-7, 1.5e-7, 5e-324, 1e21, 1.2345e25, 1.7976931348623157e308];
  const controls = [0.000001, 0.5, 1, 2, 100000000000000000000];

  it.each([...boundaries, ...controls])("%s is written as plain decimal text with the same value", (q) => {
    const text = quantityText(q);
    expect(text).toMatch(/^\d+(\.\d+)?$/);
    expect(Number(text)).toBe(q);
  });

  it.each([...boundaries, ...controls])("an unchanged edit of quantity %s is valid and sends the same number", (q) => {
    const c = checkDraft(draftFromReceipt(withQuantity(q)));
    expect(c.errors).toEqual({});
    expect(c.input!.items[0]!.quantity).toBe(q);
  });

  it("user-typed exponent notation is still refused (policy unchanged)", () => {
    const d = { ...emptyDraft(), items: [{ ...blankItem(), quantity: "1e-7", total: "1.00" }] };
    expect(checkDraft(d).errors["items.0.quantity"]).toBe("Enter a number above 0");
  });
});
