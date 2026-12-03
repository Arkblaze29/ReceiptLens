import { mkdtempSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AppDeps } from "../src/app.js";
import type { ReceiptInput } from "../../shared/types.js";
import { createStore } from "../src/lib/store.js";

const PREFIX = path.join(tmpdir(), "receiptlens-test-");

/** A fresh, empty temp directory per call. */
export const tempDir = () => mkdtemp(PREFIX);

export const SEED_PATH = fileURLToPath(new URL("../../data/seed.json", import.meta.url));

/** A valid ReceiptInput; override any field. */
export const input = (over: Partial<ReceiptInput> = {}): ReceiptInput => ({
  merchant: "Test Shop",
  date: "2026-12-01",
  currency: "SGD",
  items: [{ name: "Thing", quantity: 1, unitPriceCents: 500, totalCents: 500 }],
  subtotalCents: null,
  taxCents: null,
  totalCents: 500,
  paymentMethod: "Cash",
  category: "Shopping",
  imageId: null,
  note: null,
  ...over,
});


/** Deps for tests that don't exercise /api/scan. The scanner fails loudly if it is ever called. */
export function baseDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    model: "test-model",
    scanReceipt: async () => {
      throw new Error("scanner not expected in this test");
    },
    uploadsDir: mkdtempSync(PREFIX),
    store: createStore(mkdtempSync(PREFIX), SEED_PATH),
    ...overrides,
  };
}
