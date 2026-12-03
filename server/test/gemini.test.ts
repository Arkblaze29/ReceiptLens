import { describe, it, expect, vi, afterEach } from "vitest";
import {
  normaliseExtraction,
  createGeminiScanner,
  ScanError,
  PRIMARY_MODEL,
  googleReason,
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
      paymentMethod: "VISA",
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

  it("blank currency string → SGD with the 'not shown' warning", () => {
    const r = normaliseExtraction({ ...validRaw(), currency: "   " }, TODAY);
    expect(r.extraction.currency).toBe("SGD");
    expect(r.warnings).toEqual(["Currency not shown — assumed SGD"]);
  });

  // Review task-03 S1: a present foreign currency must never be relabelled SGD.
  it("'RM' → MYR, never SGD: non-SGD warning kept, totals note in MYR (task-03 S1 repro)", () => {
    const raw = { ...validRaw(), currency: "RM", items: [{ name: "Nasi lemak", total: "RM12.00" }], subtotal: null, total: "RM12.00" };
    const r = normaliseExtraction(raw, TODAY);
    expect(r.extraction.currency).toBe("MYR");
    expect(r.extraction.totalCents).toBe(1200);
    expect(r.warnings).toContain("Non-SGD receipt (MYR) — amounts not converted");
    expect(r.warnings.join(" ")).not.toMatch(/assumed SGD/);
    expect(r.totalsCheck.note).toContain("MYR 12.00");
    expect(r.totalsCheck.note).not.toContain("$");
  });

  it.each(["rm", " Rm ", "MYR", "myr"])("currency %j → MYR", (currency) => {
    const r = normaliseExtraction({ ...validRaw(), currency }, TODAY);
    expect(r.extraction.currency).toBe("MYR");
    expect(r.warnings).toContain("Non-SGD receipt (MYR) — amounts not converted");
  });

  it.each(["S$", "s$", "SG$", "SGD", "sgd"])("currency %j → SGD with no warning", (currency) => {
    const r = normaliseExtraction({ ...validRaw(), currency }, TODAY);
    expect(r.extraction.currency).toBe("SGD");
    expect(r.warnings).toEqual([]);
  });

  // Shang, 3 Dec: when the currency is present but unclear, the user picks it on the verify form.
  // It is never forced to SGD, and the rest of the scan is kept.
  it.each(["$", "US$", "RM$", "Ringgit", "€", "12", "SGD/MYR", "S", "SGDX"])(
    "unclear currency %j → null (user picks), warning, never SGD, rest of the scan kept",
    (currency) => {
      const r = normaliseExtraction({ ...validRaw(), currency }, TODAY);
      expect(r.extraction.currency).toBeNull();
      expect(r.warnings).toEqual([`Currency unclear ("${currency}") — choose it before saving`]);
      const clean = normaliseExtraction(validRaw(), TODAY);
      expect({ ...r.extraction, currency: "SGD" }).toEqual(clean.extraction);
      expect(r.totalsCheck.status).toBe("match");
      expect(r.totalsCheck.note).toContain("9.00");
      expect(r.totalsCheck.note).not.toMatch(/\$|SGD|null/);
      expect(r.unreadable).toBe(false);
    },
  );

  it("unclear currency text in the warning is capped", () => {
    const r = normaliseExtraction({ ...validRaw(), currency: "X".repeat(500) }, TODAY);
    expect(r.extraction.currency).toBeNull();
    expect(r.warnings[0]!.length).toBeLessThan(80);
  });

  it("other three-letter codes are kept and flagged as non-SGD", () => {
    const r = normaliseExtraction({ ...validRaw(), currency: "usd" }, TODAY);
    expect(r.extraction.currency).toBe("USD");
    expect(r.warnings).toContain("Non-SGD receipt (USD) — amounts not converted");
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

  // Shang, 3 Dec: never save personal details. The payment method keeps the type only, no card digits at all.
  it.each([
    ["VISA 4111 1111 1111 1234", "VISA"],
    ["MC 5500-0000-0000-0004", "MC"],
    ["VISA ****1234", "VISA"],
    ["MASTER 6231", "MASTER"],
    ["AMEX XXXX-XXXX-XXXX-1005", "AMEX"],
    ["Mastercard •••• 4242 (contactless)", "Mastercard (contactless)"],
    ["NETS", "NETS"],
    ["VISA / MASTER", "VISA / MASTER"],
  ])("payment method %j keeps no card digits → %j", (raw, expected) => {
    const r = normaliseExtraction({ ...validRaw(), payment_method: raw }, TODAY);
    expect(r.extraction.paymentMethod).toBe(expected);
  });

  // Codex task-05 S2: card digits in any script (full-width, Arabic-Indic) are digits too.
  it.each([
    ["VISA １２３４", "VISA"],
    ["MASTER ١٢٣٤", "MASTER"],
    ["AMEX **** ４２４２", "AMEX"],
    ["VISA 12٣٤", "VISA"],
  ])("payment method %j keeps no Unicode digits → %j", (raw, expected) => {
    const r = normaliseExtraction({ ...validRaw(), payment_method: raw }, TODAY);
    expect(r.extraction.paymentMethod).toBe(expected);
    expect(r.extraction.paymentMethod).not.toMatch(/\p{Nd}/u);
  });

  it("a payment method of only non-ASCII card digits becomes null", () => {
    const r = normaliseExtraction({ ...validRaw(), payment_method: "١٢٣٤" }, TODAY);
    expect(r.extraction.paymentMethod).toBeNull();
  });

  it("a payment method that is only a card number becomes null", () => {
    const r = normaliseExtraction({ ...validRaw(), payment_method: "**** 1234" }, TODAY);
    expect(r.extraction.paymentMethod).toBeNull();
  });

  it("caps very long text fields at 200 characters", () => {
    const r = normaliseExtraction({ ...validRaw(), merchant: "A".repeat(500) }, TODAY);
    expect(r.extraction.merchant).toHaveLength(200);
  });

  // Task 5 live scans: Gemini listed "GST 9%" as an item as well as in tax.
  describe("tax/subtotal/total lines listed as items", () => {
    const curryRaw = () => ({
      ...validRaw(),
      merchant: null,
      items: [
        { name: "Super Monster Curry", quantity: 1, unit_price: "22.50", total: "22.50" },
        { name: "SVC CHG 10%", quantity: null, unit_price: null, total: "2.25" },
        { name: "GST 9%", quantity: null, unit_price: null, total: "2.23" },
      ],
      subtotal: "22.50",
      tax: "2.23",
      total: "26.98",
    });

    it("drops a GST line that repeats the printed tax, with a warning; service charge stays", () => {
      const r = normaliseExtraction(curryRaw(), TODAY);
      expect(r.extraction.items.map((i) => i.name)).toEqual(["Super Monster Curry", "SVC CHG 10%"]);
      expect(r.warnings).toContain('Left out "GST 9%" from the items: it repeats the printed tax');
      expect(r.totalsCheck).toMatchObject({ status: "match", basis: "items+tax", subtotalMatches: true });
    });

    it.each([
      ["Subtotal", "subtotal", "22.50"],
      ["SUBTTL", "subtotal", "22.50"],
      ["Sub-Total", "subtotal", "22.50"],
      ["TOTAL", "total", "26.98"],
      ["Tax", "tax", "2.23"],
      ["GST 9% (Inclusive)", "tax", "2.23"],
      ["GST @ 9%", "tax", "2.23"],
      ["9% GST", "tax", "2.23"],
      ["Sub Total:", "subtotal", "22.50"],
      ["GRAND TOTAL", "total", "26.98"],
      ["TOTAL (SGD)", "total", "26.98"],
      ["Total S$", "total", "26.98"],
    ])("drops %j when it equals the printed %s", (name, field, amount) => {
      const raw = curryRaw();
      raw.items = [raw.items[0]!, raw.items[1]!, { name, quantity: null, unit_price: null, total: amount }];
      const r = normaliseExtraction(raw, TODAY);
      expect(r.extraction.items.map((i) => i.name)).toEqual(["Super Monster Curry", "SVC CHG 10%"]);
      expect(r.warnings).toContain(`Left out "${name}" from the items: it repeats the printed ${field}`);
    });

    it("keeps a tax-named line whose amount differs from the printed tax", () => {
      const raw = curryRaw();
      raw.items[2]!.total = "5.00";
      const r = normaliseExtraction(raw, TODAY);
      expect(r.extraction.items).toHaveLength(3);
      expect(r.warnings.join(" ")).not.toMatch(/Left out/);
    });

    it("keeps a GST line when no tax was printed separately (nothing to repeat)", () => {
      const r = normaliseExtraction({ ...curryRaw(), tax: null }, TODAY);
      expect(r.extraction.items).toHaveLength(3);
    });

    it("never drops ordinary items that happen to share the amount", () => {
      const raw = curryRaw();
      raw.items[2] = { name: "Taxi voucher", quantity: null, unit_price: null, total: "2.23" };
      expect(normaliseExtraction(raw, TODAY).extraction.items).toHaveLength(3);
    });

    // Codex task-05 S1: a prefix match plus an equal amount doesn't prove a repeat; keep the item, warn.
    it.each([
      ["Total Gym pass", "total"],
      ["Subtotal workbook", "subtotal"],
      ["Tax-free voucher", "tax"],
    ])("keeps the genuine item %j even when its amount equals the printed %s, and warns", (name, field) => {
      const raw = {
        ...validRaw(),
        items: [{ name, quantity: 1, unit_price: "100.00", total: "100.00" }],
        subtotal: field === "subtotal" || field === "total" ? "100.00" : null,
        tax: field === "tax" ? "100.00" : null,
        total: field === "tax" ? "200.00" : "100.00",
      };
      const r = normaliseExtraction(raw, TODAY);
      expect(r.extraction.items.map((i) => i.name)).toEqual([name]);
      expect(r.warnings.join(" ")).not.toMatch(/Left out/);
      expect(r.warnings).toContain(`"${name}" has the same amount as the printed ${field}: check it isn't a repeat of it`);
    });

    it("a single genuine item that equals the total still reconciles", () => {
      const raw = {
        ...validRaw(),
        items: [{ name: "Total Gym pass", quantity: 1, unit_price: "100.00", total: "100.00" }],
        subtotal: "100.00", tax: null, total: "100.00",
      };
      expect(normaliseExtraction(raw, TODAY).totalsCheck).toMatchObject({ status: "match", subtotalMatches: true });
    });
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

  // Pinned from Codex's task-03 probes (review focus 2): the transport rejecting *because* of the abort
  // must still read as a timeout, and must not trigger the fallback.
  it("transport rejects with AbortError as the deadline fires → AI_TIMEOUT", async () => {
    const generate: GenerateFn = ({ signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
      );
    expect(await scanErrorCode(createGeminiScanner(generate, { timeoutMs: 50 })(IMAGE, "image/png"))).toBe(
      "AI_TIMEOUT",
    );
  });

  it("transport rejects with 503 as the deadline fires → AI_TIMEOUT, no fallback", async () => {
    const generate = vi.fn<GenerateFn>(
      ({ signal }) =>
        new Promise((_, reject) => signal.addEventListener("abort", () => reject(statusError(503)))),
    );
    expect(await scanErrorCode(createGeminiScanner(generate, { timeoutMs: 50 })(IMAGE, "image/png"))).toBe(
      "AI_TIMEOUT",
    );
    expect(generate).toHaveBeenCalledTimes(1);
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

  it("logs Google's error codes (not its message) so a live 400 says why", async () => {
    const logged: unknown[] = [];
    vi.spyOn(console, "warn").mockImplementation((...args) => void logged.push(...args));
    // The shape the SDK throws: ApiError whose message is Google's JSON error body.
    const body = {
      error: {
        code: 400,
        message: "SECRET-API-DETAIL API key not valid",
        status: "INVALID_ARGUMENT",
        details: [
          { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID", metadata: { k: "SECRET-META" } },
        ],
      },
    };
    const failing = vi.fn<GenerateFn>().mockRejectedValue(Object.assign(new Error(JSON.stringify(body)), { status: 400 }));
    expect(await scanErrorCode(createGeminiScanner(failing)(IMAGE, "image/png"))).toBe("AI_UNAVAILABLE");
    expect(logged).toEqual([`Gemini call to ${PRIMARY_MODEL} failed (status 400, INVALID_ARGUMENT/API_KEY_INVALID)`]);
  });

  it("googleReason keeps only short upper-case codes, never free text", () => {
    const err = (body: unknown) => new Error(JSON.stringify(body));
    expect(googleReason(err({ error: { status: "FAILED_PRECONDITION" } }))).toBe("FAILED_PRECONDITION");
    expect(googleReason(err({ error: { status: "SECRET text with spaces", details: [] } }))).toBeUndefined();
    expect(
      googleReason(err({ error: { details: [{ "@type": "x.ErrorInfo", reason: "AIzaSECRETlowercase" }] } })),
    ).toBeUndefined();
    expect(googleReason(err({ error: { status: "A".repeat(65) } }))).toBeUndefined();
    expect(googleReason(new Error("not json"))).toBeUndefined();
    expect(googleReason(err(null))).toBeUndefined();
    expect(googleReason("string")).toBeUndefined();
  });

  // Review task-10 S3: the diagnostic decoder must never throw (losing the SDK error's status) and logs only
  // Google's fixed codes, never other code-shaped text.
  const sdkError = (status: number, body: unknown) => Object.assign(new Error(JSON.stringify(body)), { status });
  const hostile = { error: { status: "INVALID_ARGUMENT", details: [{ "@type": { toString: null } }, { "@type": 7 }, null] } };

  it("a hostile error body never replaces the original error: 429 stays RATE_LIMITED", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const failing = vi.fn<GenerateFn>().mockRejectedValue(sdkError(429, hostile));
    expect(await scanErrorCode(createGeminiScanner(failing)(IMAGE, "image/png"))).toBe("RATE_LIMITED");
  });

  it("a hostile error body never blocks the 503 fallback", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const generate = vi
      .fn<GenerateFn>()
      .mockRejectedValueOnce(sdkError(503, hostile))
      .mockResolvedValueOnce({ text: OK_TEXT });
    await createGeminiScanner(generate)(IMAGE, "image/png");
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0].model).toBe(FALLBACK_MODEL);
  });

  it("googleReason logs only Google's fixed codes, from a real ErrorInfo entry", () => {
    const info = (reason: unknown, type: unknown = "type.googleapis.com/google.rpc.ErrorInfo") => ({ "@type": type, reason });
    const reason = (status: unknown, details: unknown[] = []) =>
      googleReason(sdkError(400, { error: { status, details } }));
    expect(reason("FAILED_PRECONDITION", [info("LOCATION_POLICY_VIOLATED")])).toBe(
      "FAILED_PRECONDITION/LOCATION_POLICY_VIOLATED",
    );
    // Code-shaped but not Google's: dropped.
    expect(reason("FICTIONAL_RECEIPT_CONTENT", [info("FICTIONAL_SECRET_TOKEN")])).toBeUndefined();
    // A real reason under any other type name: dropped.
    expect(reason("INVALID_ARGUMENT", [info("API_KEY_INVALID", "not-google.ErrorInfo")])).toBe("INVALID_ARGUMENT");
    expect(reason("INVALID_ARGUMENT", [info("API_KEY_INVALID", "type.googleapis.com/google.rpc.ErrorInfoX")])).toBe(
      "INVALID_ARGUMENT",
    );
    // Inherited names are not codes.
    expect(reason("toString", [info("constructor")])).toBeUndefined();
    expect(googleReason(sdkError(400, hostile))).toBe("INVALID_ARGUMENT");
    expect(googleReason(sdkError(400, { error: { status: "INVALID_ARGUMENT", details: { length: 1 } } }))).toBe(
      "INVALID_ARGUMENT",
    );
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
