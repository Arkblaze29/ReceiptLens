import { mkdtempSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AppDeps } from "../src/app.js";

const PREFIX = path.join(tmpdir(), "receiptlens-test-");

/** A fresh, empty temp directory per call. */
export const tempDir = () => mkdtemp(PREFIX);

/** Deps for tests that don't exercise /api/scan. The scanner fails loudly if it is ever called. */
export function baseDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    model: "test-model",
    scanReceipt: async () => {
      throw new Error("scanner not expected in this test");
    },
    uploadsDir: mkdtempSync(PREFIX),
    ...overrides,
  };
}
