import { describe, it, expect } from "vitest";
import request from "supertest";
import { readdir, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createApp } from "../src/app.js";
import { createStore } from "../src/lib/store.js";
import type { ScanFn } from "../src/lib/gemini.js";
import { SEED_PATH, baseDeps, input, tempDir } from "./helpers.js";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const IMAGE_ID = "0b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png";

async function setup(scanReceipt?: ScanFn) {
  const uploadsDir = await tempDir();
  const store = createStore(await tempDir(), SEED_PATH);
  const app = createApp(baseDeps({ uploadsDir, store, ...(scanReceipt ? { scanReceipt } : {}) }));
  return { app, uploadsDir, store };
}

const post = (app: Parameters<typeof request>[0], body: unknown) => request(app).post("/api/receipts").send(body as object);

describe("receipts API", () => {
  it("GET /api/receipts lists the 4 seed receipts", async () => {
    const { app } = await setup();
    const res = await request(app).get("/api/receipts");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(4);
  });

  it("POST → 201 with id and createdAt; GET by id; PUT; DELETE → 204; then 404", async () => {
    const { app } = await setup();
    const created = await post(app, input());
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject(input());
    const id = created.body.id;

    expect((await request(app).get(`/api/receipts/${id}`)).body).toEqual(created.body);

    const put = await request(app).put(`/api/receipts/${id}`).send(input({ merchant: "Edited" }));
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ id, merchant: "Edited", createdAt: created.body.createdAt });

    expect((await request(app).delete(`/api/receipts/${id}`)).status).toBe(204);
    const gone = await request(app).get(`/api/receipts/${id}`);
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe("NOT_FOUND");
    expect((await request(app).put(`/api/receipts/${id}`).send(input())).status).toBe(404);
    expect((await request(app).delete(`/api/receipts/${id}`)).status).toBe(404);
  });

  it("blank optional amounts (tax, subtotal, unit price) → 201, stored as null", async () => {
    const { app } = await setup();
    const body = input({
      taxCents: null,
      subtotalCents: null,
      items: [{ name: null, quantity: null, unitPriceCents: null, totalCents: 500 }],
    });
    const res = await post(app, body);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ taxCents: null, subtotalCents: null });
    expect(res.body.items[0].unitPriceCents).toBeNull();
  });

  it("receipt totalCents: null → 201 and stored as null (Shang: blank total allowed)", async () => {
    const { app, store } = await setup();
    const res = await post(app, input({ totalCents: null }));
    expect(res.status).toBe(201);
    expect((await store.get(res.body.id))!.totalCents).toBeNull();
  });

  it("the payment method is saved without card digits (Shang: no personal details)", async () => {
    const { app } = await setup();
    const res = await post(app, input({ paymentMethod: "VISA 4111 1111 1111 1234" }));
    expect(res.body.paymentMethod).toBe("VISA");
    const onlyDigits = await post(app, input({ paymentMethod: "**** 1234" }));
    expect(onlyDigits.body.paymentMethod).toBeNull();
  });

  it.each([
    ["totalCents: 12.5", { totalCents: 12.5 }, "totalCents"],
    ["totalCents as a string", { totalCents: "5.00" }, "totalCents"],
    ["an unsafe integer", { totalCents: 2 ** 53 }, "totalCents"],
    ["taxCents: 1.5", { taxCents: 1.5 }, "taxCents"],
    ["item totalCents: null", { items: [{ name: "x", quantity: null, unitPriceCents: null, totalCents: null }] }, "items.0.totalCents"],
    ["item unitPriceCents: 1.1", { items: [{ name: "x", quantity: 1, unitPriceCents: 1.1, totalCents: 1 }] }, "items.0.unitPriceCents"],
    ["currency: null (carried from task-03)", { currency: null }, "currency"],
    ["currency: 'sgd'", { currency: "sgd" }, "currency"],
    ["currency: 'S$'", { currency: "S$" }, "currency"],
    ["an unknown category", { category: "Food" }, "category"],
    ["a missing category", { category: undefined }, "category"],
    ["date: 2026-02-30", { date: "2026-02-30" }, "date"],
    ["date: 03/12/2026", { date: "03/12/2026" }, "date"],
    ["imageId: 'abc'", { imageId: "abc" }, "imageId"],
    ["imageId: '../x.png'", { imageId: "../x.png" }, "imageId"],
    ["a 201-character merchant", { merchant: "A".repeat(201) }, "merchant"],
    ["201 items", { items: Array.from({ length: 201 }, () => ({ name: null, quantity: null, unitPriceCents: null, totalCents: 1 })) }, "items"],
    ["quantity: -1", { items: [{ name: "x", quantity: -1, unitPriceCents: null, totalCents: 1 }] }, "items.0.quantity"],
  ])("%s → 400 VALIDATION_ERROR naming the field", async (_label, over, field) => {
    const { app } = await setup();
    const res = await post(app, { ...input(), ...over });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.message.startsWith(`${field}: `)).toBe(true);
  });

  it("a body that isn't an object → 400 VALIDATION_ERROR", async () => {
    const { app } = await setup();
    const res = await request(app).post("/api/receipts").set("Content-Type", "application/json").send("[1,2]");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("an imageId whose file doesn't exist → 400 VALIDATION_ERROR", async () => {
    const { app } = await setup();
    const res = await post(app, input({ imageId: IMAGE_ID }));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: "VALIDATION_ERROR" });
    expect(res.body.error.message).toMatch(/^imageId: /);
  });

  it("an image already attached to another receipt → 409 IMAGE_IN_USE", async () => {
    const { app, uploadsDir } = await setup();
    await writeFile(path.join(uploadsDir, IMAGE_ID), PNG);
    expect((await post(app, input({ imageId: IMAGE_ID }))).status).toBe(201);
    const again = await post(app, input({ imageId: IMAGE_ID }));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("IMAGE_IN_USE");
  });

  it("unknown keys are dropped, and id/createdAt in the body are ignored", async () => {
    const { app } = await setup();
    const res = await post(app, { ...input(), id: "mine", createdAt: "1999-01-01T00:00:00Z", admin: true });
    expect(res.status).toBe(201);
    expect(res.body.id).not.toBe("mine");
    expect(res.body.createdAt).not.toBe("1999-01-01T00:00:00Z");
    expect(res.body).not.toHaveProperty("admin");
  });
});

describe("images API", () => {
  it.each(["..%2F..%2Fpackage.json", "abc", "..%2Fx.png", `${IMAGE_ID.toUpperCase()}`])(
    "GET /api/images/%s → 404 NOT_FOUND",
    async (id) => {
      const { app } = await setup();
      const res = await request(app).get(`/api/images/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    },
  );

  it("a well-formed id with no file → 404", async () => {
    const { app } = await setup();
    expect((await request(app).get(`/api/images/${IMAGE_ID}`)).status).toBe(404);
  });

  it("serves an existing image with its type and nosniff", async () => {
    const { app, uploadsDir } = await setup();
    await writeFile(path.join(uploadsDir, IMAGE_ID), PNG);
    const res = await request(app).get(`/api/images/${IMAGE_ID}`).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.compare(res.body as Buffer, PNG)).toBe(0);
  });
});

describe("POST /api/demo/reset", () => {
  it("restores the 4 seed receipts and clears uploaded images only", async () => {
    const { app, uploadsDir } = await setup();
    await post(app, input());
    await mkdir(uploadsDir, { recursive: true });
    await writeFile(path.join(uploadsDir, IMAGE_ID), PNG);
    await writeFile(path.join(uploadsDir, "keep-me.txt"), "not an image id");

    const res = await request(app).post("/api/demo/reset");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(4);
    expect((await request(app).get("/api/receipts")).body).toHaveLength(4);
    expect(await readdir(uploadsDir)).toEqual(["keep-me.txt"]);
  });

  it("works when the uploads folder doesn't exist yet", async () => {
    const { app, uploadsDir } = await setup();
    const { rm } = await import("node:fs/promises");
    await rm(uploadsDir, { recursive: true, force: true });
    expect((await request(app).post("/api/demo/reset")).status).toBe(200);
  });
});

describe("scan → save → image → delete (review task-00 S1)", () => {
  it("the scanned image is served, then removed with its receipt", async () => {
    const raw = {
      readable: true, issue: null, merchant: "Greenleaf Mart", date: "2026-11-28", currency: "SGD",
      items: [{ name: "Apples", quantity: 1, unit_price: "4.50", total: "4.50" }],
      subtotal: null, tax: null, total: "4.50", payment_method: "Cash",
    };
    const { app, uploadsDir } = await setup(async () => raw);
    const scan = await request(app).post("/api/scan").attach("image", PNG, { filename: "r.png", contentType: "image/png" });
    expect(scan.status).toBe(200);
    const imageId: string = scan.body.imageId;

    const saved = await post(app, {
      ...scan.body.extraction,
      category: scan.body.suggestedCategory,
      imageId,
      note: null,
    });
    expect(saved.status).toBe(201);

    const img = await request(app).get(`/api/images/${imageId}`).buffer(true);
    expect(img.status).toBe(200);
    expect(Buffer.compare(img.body as Buffer, PNG)).toBe(0);

    expect((await request(app).delete(`/api/receipts/${saved.body.id}`)).status).toBe(204);
    expect(await readdir(uploadsDir)).toEqual([]);
    expect((await request(app).get(`/api/images/${imageId}`)).status).toBe(404);
  });
});
