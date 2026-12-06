import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createStore } from "../src/lib/store.js";
import { CSV_HEADER, centsToDecimal, csvCell, receiptsToCsv } from "../src/lib/csv.js";
import type { Receipt } from "../../shared/types.js";
import { SEED_PATH, baseDeps, input, tempDir } from "./helpers.js";

const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  ...input(),
  id: "r1",
  createdAt: "2026-12-01T03:04:05.000Z",
  ...over,
});

/** Splits our own output back into rows of raw lines; enough for fields without line breaks. */
const lines = (csv: string) => csv.replace(/^\uFEFF/, "").split("\r\n");

describe("centsToDecimal", () => {
  it.each([
    [0, "0.00"],
    [5, "0.05"],
    [2180, "21.80"],
    [-150, "-1.50"],
    [-5, "-0.05"],
    [123456789, "1234567.89"],
    [Number.MAX_SAFE_INTEGER, "90071992547409.91"],
    // (cents / 100).toFixed(2) gets these wrong: exact digits, not float maths.
    [9007199254740990, "90071992547409.90"],
    [-9007199254740985, "-90071992547409.85"],
  ])("%d cents → %s, with no grouping and no currency sign", (cents, out) => {
    expect(centsToDecimal(cents)).toBe(out);
  });

  it("leaves a blank amount blank, never 0", () => {
    expect(centsToDecimal(null)).toBe("");
  });
});

describe("csvCell", () => {
  it("leaves plain text alone", () => {
    expect(csvCell("Kopi Corner")).toBe("Kopi Corner");
  });

  it.each([
    ['Say "hi"', '"Say ""hi"""'],
    ["a,b", '"a,b"'],
    ["line\nbreak", '"line\nbreak"'],
    ["cr\rhere", '"cr\rhere"'],
  ])("quotes %j per RFC 4180", (value, out) => {
    expect(csvCell(value)).toBe(out);
  });

  it.each([
    "=1+1", "+65 1234", "-2+3", "@SUM(A1)", "\tTab", "\rCR", "\nLF",
    // Full-width forms, which some spreadsheet locales also treat as formula starters (review task-11 S1).
    "＝1+1", "＋65", "－2+3", "＠SUM(1)",
    // Small-form = + - and the minus sign: same look-alike family, guarded as a precaution (code review, 6 Dec).
    "﹦1+1", "﹢65", "﹣2+3", "−2+3",
  ])(
    "neutralises a text cell that a spreadsheet would run as a formula: %j",
    (value) => {
      const cell = csvCell(value);
      const unquoted = cell.startsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell;
      expect(unquoted).toBe(`'${value}`);
    },
  );

  it("writes null as an empty cell", () => {
    expect(csvCell(null)).toBe("");
  });
});

describe("receiptsToCsv", () => {
  it("starts with a BOM (so Excel reads UTF-8) and the header, and uses CRLF", () => {
    const csv = receiptsToCsv([]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(lines(csv)).toEqual([CSV_HEADER.join(","), ""]);
  });

  it("writes one row per receipt with amounts as plain decimals and blanks for nulls", () => {
    const csv = receiptsToCsv([
      receipt({
        merchant: "Café Ünïcode",
        totalCents: 2180,
        subtotalCents: null,
        taxCents: 180,
        paymentMethod: null,
        note: "lunch, team",
        items: [
          { name: "A", quantity: 1, unitPriceCents: 2000, totalCents: 2000 },
          { name: "Discount", quantity: null, unitPriceCents: null, totalCents: -150 },
        ],
      }),
    ]);
    const [header, row, end] = lines(csv);
    expect(header).toBe(
      "date,merchant,category,currency,total,subtotal,tax,payment_method,item_count,note,id,created_at",
    );
    expect(row).toBe('2026-12-01,Café Ünïcode,Shopping,SGD,21.80,,1.80,,2,"lunch, team",r1,2026-12-01T03:04:05.000Z');
    expect(end).toBe("");
  });

  it("keeps a blank total and a blank date blank", () => {
    const [, row] = lines(receiptsToCsv([receipt({ totalCents: null, date: null })]));
    expect(row.split(",")[0]).toBe("");
    expect(row.split(",")[4]).toBe("");
  });

  it("neutralises a formula in the merchant, payment method and note", () => {
    const [, row] = lines(receiptsToCsv([receipt({ merchant: "=HYPERLINK(1)", paymentMethod: "@x", note: "+1" })]));
    expect(row).toContain("'=HYPERLINK(1)");
    expect(row).toContain("'@x");
    expect(row).toContain("'+1");
  });

  it("keeps a negative amount a number, not neutralised text", () => {
    const [, row] = lines(receiptsToCsv([receipt({ totalCents: -150 })]));
    expect(row.split(",")[4]).toBe("-1.50");
  });
});

describe("GET /api/receipts.csv", () => {
  async function setup() {
    const store = createStore(await tempDir(), SEED_PATH);
    return { app: createApp(baseDeps({ store })), store };
  }

  it("downloads every receipt, newest first, as an attachment that isn't cached", async () => {
    const { app, store } = await setup();
    const res = await request(app).get("/api/receipts.csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="receiptlens-receipts.csv"');
    expect(res.headers["cache-control"]).toBe("no-store");
    const rows = lines(res.text);
    const ids = (await store.list()).map((r) => r.id);
    expect(rows).toHaveLength(ids.length + 2);
    expect(rows.slice(1, -1).map((r) => r.split(",")[10])).toEqual(ids);
  });

  it("neutralises full-width formula starters saved through the API (review task-11 S1)", async () => {
    const { app } = await setup();
    const starters = ["＝1+1", "＋65", "－2+3", "＠SUM(1)"];
    for (const merchant of starters) {
      expect((await request(app).post("/api/receipts").send(input({ merchant, note: merchant }))).status).toBe(201);
    }
    const res = await request(app).get("/api/receipts.csv");
    const cells = lines(res.text).flatMap((row) => row.split(","));
    for (const value of starters) {
      expect(cells.filter((c) => c === `'${value}`)).toHaveLength(2);
      expect(cells).not.toContain(value);
    }
  });

  it("includes a receipt saved a moment ago", async () => {
    const { app } = await setup();
    await request(app).post("/api/receipts").send(input({ merchant: "Fresh Fictional Shop" }));
    const res = await request(app).get("/api/receipts.csv");
    expect(res.text).toContain("Fresh Fictional Shop");
  });

  it("answers HEAD with the same headers and no body", async () => {
    const { app } = await setup();
    const res = await request(app).head("/api/receipts.csv");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.text ?? "").toBe("");
  });

  it("gives a JSON error when the store fails", async () => {
    const store = createStore(await tempDir(), SEED_PATH);
    store.list = async () => {
      throw new Error("synthetic store failure");
    };
    const res = await request(createApp(baseDeps({ store }))).get("/api/receipts.csv");
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBeTypeOf("string");
    expect(res.text).not.toContain("synthetic store failure");
    expect(res.headers["content-disposition"]).toBeUndefined();
  });
});
