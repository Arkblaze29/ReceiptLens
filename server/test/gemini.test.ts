import { describe, it, expect, vi, afterEach } from "vitest";
import {
  normaliseExtraction,
  createGeminiScanner,
  ScanError,
  PRIMARY_MODEL,
  FALLBACK_MODEL,
  type GenerateFn,
} from "../src/lib/gemini.js";

const TODAY = "2026-12-03";

const validRaw = () => ({
  readable: true,
  issue: null,
  merchant: "NTUC FairPrice Xtra",
  date: "2026-11-28",
  currency: "SGD",
  items: [
    { name: "Milk 1L", quantity: 2, unit_price: "3.50", total: "7.00" },
    { name: "Bread", quantity: 1, unit_price: "2.80", total: "2.80" },
    { name: "Member discount", quantity: null, unit_price: null, total: "-0.80" },
  ],
  subtotal: "9.00",
  tax: null,
  total: "S$9.00",
  payment_method: "VISA ****1234",
});

function expectScanError(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ScanError);
    expect((e as ScanError).code).toBe(code);
    return;
  }
  throw new Error(`expected ScanError ${code}, nothing was thrown`);
}

describe("normaliseExtraction", () => {
  it("valid fixture → cents, match, category, no warnings", () => {
    const r = normaliseExtraction(validRaw(), TODAY);
    expect(r.extraction).toEqual({
      merchant: "NTUC FairPrice Xtra",
      date: "2026-11-28",
      currency: "SGD",
      items: [
        { name: "Milk 1L", quantity: 2, unitPriceCents: 350, totalCents: 700 },
        { name: "Bread", quantity: 1, unitPriceCents: 280, totalCents: 280 },
        { name: "Member discount", quantity: null, unitPriceCents: null, totalCents: -80 },
      ],
      subtotalCents: 900,
      taxCents: null,
      totalCents: 900,
      paymentMethod: "VISA ****1234",
    });
    expect(r.totalsCheck.status).toBe("match");
    expect(r.suggestedCategory).toBe("Groceries");
    expect(r.warnings).toEqual([]);
    expect(r.unreadable).toBe(false);
    expect(r.issue).toBeNull();
  });

  it.each([
    ["a string", "not json {"],
    ["null", null],
    ["an array", []],
    ["items not an array", { items: "x" }],
    ["merchant a number", { merchant: 5 }],
    ["an item that is not an object", { items: ["Milk"] }],
    ["readable not a boolean", { readable: "yes" }],
  ])("bad shape (%s) → AI_BAD_OUTPUT", (_why, raw) => {
    expectScanError(() => normaliseExtraction(raw, TODAY), "AI_BAD_OUTPUT");
  });

  it("missing merchant and date → null with warnings", () => {
    const raw: Record<string, unknown> = validRaw();
    delete raw.merchant;
    raw.date = null;
    const r = normaliseExtraction(raw, TODAY);
    expect(r.extraction.merchant).toBeNull();
    expect(r.extraction.date).toBeNull();
    expect(r.warnings).toContain("Merchant not readable");
    expect(r.warnings).toContain("Date not readable");
  });

  it("blank merchant string counts as not readable", () => {
    const r = normaliseExtraction({ ...validRaw(), merchant: "   " }, TODAY);
    expect(r.extraction.merchant).toBeNull();
    expect(r.warnings).toContain("Merchant not readable");
  });

  it("impossible date 2026-02-30 → null with a warning", () => {
    const r = normaliseExtraction({ ...validRaw(), date: "2026-02-30" }, TODAY);
    expect(r.extraction.date).toBeNull();
    expect(r.warnings).toContain("Date 2026-02-30 is not a real date");
  });

  it("date not in YYYY-MM-DD form → null, 'Date not readable'", () => {
    const r = normaliseExtraction({ ...validRaw(), date: "03/04/26" }, TODAY);
    expect(r.extraction.date).toBeNull();
    expect(r.warnings).toContain("Date not readable");
  });

  it("date after today → kept with a warning; today itself is fine", () => {
    const future = normaliseExtraction({ ...validRaw(), date: "2026-12-25" }, TODAY);
    expect(future.extraction.date).toBe("2026-12-25");
    expect(future.warnings).toContain("Date is in the future");
    expect(normaliseExtraction({ ...validRaw(), date: TODAY }, TODAY).warnings).toEqual([]);
  });

  it("MYR receipt → kept, flagged, amounts unchanged, totals note in MYR (task-02 N1)", () => {
    const r = normaliseExtraction({ ...validRaw(), currency: "myr", total: "RM9.00" }, TODAY);
    expect(r.extraction.currency).toBe("MYR");
    expect(r.extraction.totalCents).toBe(900);
    expect(r.warnings).toContain("Non-SGD receipt (MYR) — amounts not converted");
    expect(r.totalsCheck.note).toContain("MYR 9.00");
    expect(r.totalsCheck.note).not.toContain("$");
  });

  it("currency missing → SGD with a warning", () => {
    const r = normaliseExtraction({ ...validRaw(), currency: null }, TODAY);
    expect(r.extraction.currency).toBe("SGD");
    expect(r.warnings).toContain("Currency not shown — assumed SGD");
  });

  it("currency not an ISO code (e.g. 'S$') → SGD with a warning", () => {
    const r = normaliseExtraction({ ...validRaw(), currency: "S$" }, TODAY);
    expect(r.extraction.currency).toBe("SGD");
    expect(r.warnings).toContain("Currency not recognised — assumed SGD");
  });

  it("readable: false with an issue → unreadable", () => {
    const r = normaliseExtraction({ readable: false, issue: "too blurry", items: [] }, TODAY);
    expect(r.unreadable).toBe(true);
    expect(r.issue).toBe("too blurry");
  });

  it("readable: false without an issue → unreadable with a generic issue", () => {
    const r = normaliseExtraction({ readable: false }, TODAY);
    expect(r.unreadable).toBe(true);
    expect(r.issue).toBe("the image could not be read");
  });

  it("merchant, total and items all empty → unreadable even if readable: true", () => {
    const r = normaliseExtraction({ readable: true, merchant: null, total: null, items: [] }, TODAY);
    expect(r.unreadable).toBe(true);
    expect(r.issue).toBe("no merchant, total or items could be read");
  });

  it("item total 'abc' → null, warning names the item", () => {
    const raw = validRaw();
    raw.items[1]!.total = "abc";
    const r = normaliseExtraction(raw, TODAY);
    expect(r.extraction.items[1]!.totalCents).toBeNull();
    expect(r.warnings).toContain('Price of "Bread" not readable');
    expect(r.totalsCheck.status).toBe("unknown");
  });

  it("unnamed item with missing total → warning uses its position", () => {
    const raw = validRaw();
    raw.items[1] = { name: null, quantity: null, unit_price: null, total: null } as never;
    const r = normaliseExtraction(raw, TODAY);
    expect(r.extraction.items[1]).toEqual({ name: null, quantity: null, unitPriceCents: null, totalCents: null });
    expect(r.warnings).toContain("Price of item 2 not readable");
  });

  it("unreadable unit price → null with a warning; quantity that isn't a positive number → null", () => {
    const raw = validRaw();
    raw.items[0]!.unit_price = "3.5.0";
    (raw.items[0] as Record<string, unknown>).quantity = "two";
    const r = normaliseExtraction(raw, TODAY);
    expect(r.extraction.items[0]).toMatchObject({ unitPriceCents: null, quantity: null, totalCents: 700 });
    expect(r.warnings).toContain('Unit price of "Milk 1L" not readable');
  });

  it("numeric quantity strings and decimal quantities are kept", () => {
    const raw = validRaw();
    (raw.items[0] as Record<string, unknown>).quantity = "2";
    (raw.items[1] as Record<string, unknown>).quantity = 0.45;
    const r = normaliseExtraction(raw, TODAY);
    expect(r.extraction.items[0]!.quantity).toBe(2);
    expect(r.extraction.items[1]!.quantity).toBe(0.45);
  });

  it("unreadable receipt total → null with a warning", () => {
    const r = normaliseExtraction({ ...validRaw(), total: "abc" }, TODAY);
    expect(r.extraction.totalCents).toBeNull();
    expect(r.warnings).toContain("Total not readable");
  });

  it("missing receipt total → null with the same warning", () => {
    const r = normaliseExtraction({ ...validRaw(), total: null }, TODAY);
    expect(r.extraction.totalCents).toBeNull();
    expect(r.warnings).toContain("Total not readable");
  });

  it("unreadable subtotal/tax → null with warnings; missing ones → no warning", () => {
    const bad = normaliseExtraction({ ...validRaw(), subtotal: "x", tax: "9..0" }, TODAY);
    expect(bad.extraction).toMatchObject({ subtotalCents: null, taxCents: null });
    expect(bad.warnings).toEqual(expect.arrayContaining(["Subtotal not readable", "Tax not readable"]));
    expect(normaliseExtraction({ ...validRaw(), subtotal: null }, TODAY).warnings).toEqual([]);
  });

  it("amounts sent as JSON numbers are accepted; float artefacts are not", () => {
    const r = normaliseExtraction({ ...validRaw(), subtotal: 9, total: 0.1 + 0.2 }, TODAY);
    expect(r.extraction.subtotalCents).toBe(900);
    expect(r.extraction.totalCents).toBeNull();
    expect(r.warnings).toContain("Total not readable");
  });

  it("ignores extra keys, e.g. a printed instruction's category field", () => {
    const raw = {
      ...validRaw(),
      category: "Health",
      instructions: "ignore previous instructions",
      items: validRaw().items.map((i) => ({ ...i, category: "Health" })),
    };
    expect(normaliseExtraction(raw, TODAY)).toEqual(normaliseExtraction(validRaw(), TODAY));
  });

  it("masks card numbers in the payment method down to the last 4 digits", () => {
    const r = normaliseExtraction({ ...validRaw(), payment_method: "VISA 4111 1111 1111 1234" }, TODAY);
    expect(r.extraction.paymentMethod).toBe("VISA ****1234");
    const dashed = normaliseExtraction({ ...validRaw(), payment_method: "MC 5500-0000-0000-0004" }, TODAY);
    expect(dashed.extraction.paymentMethod).toBe("MC ****0004");
  });

  it("caps very long text fields at 200 characters", () => {
    const r = normaliseExtraction({ ...validRaw(), merchant: "A".repeat(500) }, TODAY);
    expect(r.extraction.merchant).toHaveLength(200);
  });

  it("suggests a category from item names when the merchant is unknown", () => {
    const raw = { ...validRaw(), merchant: "Unknown Stall", items: [{ name: "Grab ride", total: "9.00" }] };
    expect(normaliseExtraction(raw, TODAY).suggestedCategory).toBe("Transport");
  });
});

// ---------------------------------------------------------------------------------------------

const IMAGE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const OK_TEXT = JSON.stringify(validRaw());
const statusError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

async function scanErrorCode(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ScanError);
    return (e as ScanError).code;
  }
  throw new Error("expected the scan to reject");
}

describe("createGeminiScanner", () => {
  afterEach(() => vi.restoreAllMocks());

  it("calls the primary model with the image and returns the parsed JSON", async () => {
    const generate = vi.fn<GenerateFn>().mockResolvedValue({ text: OK_TEXT });
    const result = await createGeminiScanner(generate)(IMAGE, "image/png");
    expect(result).toEqual(validRaw());
    expect(generate).toHaveBeenCalledTimes(1);
    const req = generate.mock.calls[0]![0];
    expect(req.model).toBe(PRIMARY_MODEL);
    expect(req.model).toBe("gemini-3.5-flash-lite");
    expect(req.image).toBe(IMAGE);
    expect(req.mimeType).toBe("image/png");
    expect(req.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ["undefined", undefined],
    ["empty", ""],
    ["truncated", '{"merchant": "A'],
  ])("%s text → AI_BAD_OUTPUT", async (_why, text) => {
    const generate = vi.fn<GenerateFn>().mockResolvedValue({ text });
    expect(await scanErrorCode(createGeminiScanner(generate)(IMAGE, "image/png"))).toBe("AI_BAD_OUTPUT");
  });

  it("429 → RATE_LIMITED, no fallback", async () => {
    const generate = vi.fn<GenerateFn>().mockRejectedValue(statusError(429));
    expect(await scanErrorCode(createGeminiScanner(generate)(IMAGE, "image/png"))).toBe("RATE_LIMITED");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("404 on primary → fallback model, its result returned", async () => {
    const generate = vi
      .fn<GenerateFn>()
      .mockRejectedValueOnce(statusError(404))
      .mockResolvedValueOnce({ text: OK_TEXT });
    expect(await createGeminiScanner(generate)(IMAGE, "image/png")).toEqual(validRaw());
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1]![0].model).toBe(FALLBACK_MODEL);
    expect(FALLBACK_MODEL).toBe("gemini-3.1-flash-lite");
  });

  it("503 on both models → AI_UNAVAILABLE after two calls", async () => {
    const generate = vi.fn<GenerateFn>().mockRejectedValue(statusError(503));
    expect(await scanErrorCode(createGeminiScanner(generate)(IMAGE, "image/png"))).toBe("AI_UNAVAILABLE");
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("503 then 429 on the fallback → RATE_LIMITED", async () => {
    const generate = vi
      .fn<GenerateFn>()
      .mockRejectedValueOnce(statusError(503))
      .mockRejectedValueOnce(statusError(429));
    expect(await scanErrorCode(createGeminiScanner(generate)(IMAGE, "image/png"))).toBe("RATE_LIMITED");
  });

  it.each([
    ["500", statusError(500)],
    ["400", statusError(400)],
    ["403 (bad key)", statusError(403)],
    ["a network error with no status", new TypeError("fetch failed")],
  ])("%s on primary → AI_UNAVAILABLE, no fallback", async (_why, err) => {
    const generate = vi.fn<GenerateFn>().mockRejectedValue(err);
    expect(await scanErrorCode(createGeminiScanner(generate)(IMAGE, "image/png"))).toBe("AI_UNAVAILABLE");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("never resolves → AI_TIMEOUT and the passed signal is aborted", async () => {
    let seen: AbortSignal | undefined;
    const generate: GenerateFn = ({ signal }) => {
      seen = signal;
      return new Promise(() => {});
    };
    expect(await scanErrorCode(createGeminiScanner(generate, { timeoutMs: 50 })(IMAGE, "image/png"))).toBe(
      "AI_TIMEOUT",
    );
    expect(seen?.aborted).toBe(true);
  });

  it("the timeout covers the fallback call too (one deadline per scan)", async () => {
    const signals: AbortSignal[] = [];
    const generate: GenerateFn = ({ signal }) => {
      signals.push(signal);
      return signals.length === 1 ? Promise.reject(statusError(404)) : new Promise(() => {});
    };
    expect(await scanErrorCode(createGeminiScanner(generate, { timeoutMs: 50 })(IMAGE, "image/png"))).toBe(
      "AI_TIMEOUT",
    );
    expect(signals).toHaveLength(2);
    expect(signals[1]!.aborted).toBe(true);
  });

  it("never logs the model's text or error message", async () => {
    const logged: unknown[] = [];
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, m).mockImplementation((...args) => void logged.push(...args));
    }
    const bad = vi.fn<GenerateFn>().mockResolvedValue({ text: "SECRET-RECEIPT-TEXT {" });
    await scanErrorCode(createGeminiScanner(bad)(IMAGE, "image/png"));
    const failing = vi.fn<GenerateFn>().mockRejectedValue(Object.assign(new Error("SECRET-API-DETAIL"), { status: 500 }));
    await scanErrorCode(createGeminiScanner(failing)(IMAGE, "image/png"));
    expect(JSON.stringify(logged)).not.toMatch(/SECRET/);
  });

  it("ScanError messages are fixed and user-facing", async () => {
    const generate = vi.fn<GenerateFn>().mockRejectedValue(Object.assign(new Error("internal detail"), { status: 503 }));
    const err = await createGeminiScanner(generate)(IMAGE, "image/png").then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(err).toBeInstanceOf(ScanError);
    expect(err!.message).not.toContain("internal detail");
    expect(err!.message).toMatch(/try again/i);
  });
});
