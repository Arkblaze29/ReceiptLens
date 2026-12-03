// Plain-Node smoke check of the compiled output (review task-02 B1).
// Vitest and Vite transform TypeScript sources, so they can't catch a module-format mismatch in dist/.
// This imports the emitted shared modules with stock Node and executes them, including totals → money.
import assert from "node:assert/strict";

const dist = new URL("../dist/shared/", import.meta.url);
const money = await import(new URL("money.js", dist).href);
const categories = await import(new URL("categories.js", dist).href);
const totals = await import(new URL("totals.js", dist).href);

assert.equal(money.toCents("S$1,234.50"), 123450);
assert.equal(money.formatCents(123450), "$1,234.50");
assert.equal(categories.suggestCategory("NTUC FairPrice", []), "Groceries");
const line = (totalCents) => ({ name: null, quantity: null, unitPriceCents: null, totalCents });
const check = totals.checkTotals([line(10000), line(1000)], null, 990, 11990);
assert.equal(check.status, "match");
assert.match(check.note, /\$119\.90/); // formatCents reached through totals' own import of money
assert.match(totals.checkTotals([line(1200)], null, null, 1200, "MYR").note, /MYR 12\.00/);

// Task 3: the compiled Gemini module, which imports @google/genai and zod, loads and runs under stock Node.
const gemini = await import(new URL("../dist/server/src/lib/gemini.js", import.meta.url).href);
const scan = gemini.normaliseExtraction(
  { readable: true, merchant: "Smoke Mart", date: "2026-01-02", currency: "SGD", items: [{ name: "A", total: "1.50" }], total: "1.50" },
  "2026-12-03",
);
assert.equal(scan.extraction.totalCents, 150);
assert.equal(scan.totalsCheck.status, "match");
assert.equal(typeof gemini.createGenaiTransport("smoke-test-key"), "function"); // SDK constructs; no request is made

// Task 4: the compiled app (express, multer, express-rate-limit, the scan route) builds under stock Node.
const { createApp } = await import(new URL("../dist/server/src/app.js", import.meta.url).href);
const upload = await import(new URL("../dist/server/src/lib/upload.js", import.meta.url).href);
// Task 6: the compiled store reads the real seed and writes receipts.json in a temp folder.
const { mkdtemp, rm } = await import("node:fs/promises");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");
const { fileURLToPath } = await import("node:url");
const { createStore } = await import(new URL("../dist/server/src/lib/store.js", import.meta.url).href);
const { parseReceiptInput } = await import(new URL("../dist/server/src/lib/validate.js", import.meta.url).href);
const smokeDir = await mkdtemp(join(tmpdir(), "receiptlens-smoke-"));
try {
  const store = createStore(smokeDir, fileURLToPath(new URL("../../data/seed.json", import.meta.url)));
  assert.equal((await store.list()).length, 4);
  const { computeStats } = await import(new URL("../dist/server/src/lib/stats.js", import.meta.url).href);
  assert.equal(computeStats(await store.list(), "all", new Date()).count, 4);
  const { sweepAbandonedPhotos } = await import(new URL("../dist/server/src/lib/sweep.js", import.meta.url).href);
  const { createLock } = await import(new URL("../dist/server/src/lib/lock.js", import.meta.url).href);
  assert.deepEqual(await sweepAbandonedPhotos({ store, uploadsDir: join(smokeDir, "no-uploads"), lock: createLock() }), []);
  const app = createApp({ model: "smoke", scanReceipt: async () => ({}), uploadsDir: "unused", store });
  assert.equal(typeof app.listen, "function");

  // Task 10: the compiled app serves a built client and keeps JSON errors for /api, over a real socket.
  const { writeFile } = await import("node:fs/promises");
  const { parseTrustProxyHops } = await import(new URL("../dist/server/src/lib/config.js", import.meta.url).href);
  assert.equal(parseTrustProxyHops(undefined), 1);
  assert.throws(() => parseTrustProxyHops("true"));
  await writeFile(join(smokeDir, "index.html"), "<!doctype html><p>smoke page");
  const served = createApp({ model: "smoke", scanReceipt: async () => ({}), uploadsDir: "unused", store, clientDist: smokeDir });
  const server = await new Promise((resolve) => {
    const s = served.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const page = await fetch(`${base}/dashboard`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /smoke page/);
    const api = await fetch(`${base}/api/nope`);
    assert.equal(api.status, 404);
    assert.equal((await api.json()).error.code, "NOT_FOUND");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
} finally {
  await rm(smokeDir, { recursive: true, force: true });
}
assert.equal(parseReceiptInput({ totalCents: 1.5 }).ok, false);
assert.equal(upload.sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");

console.log("smoke-dist: OK (stock Node imported and ran dist/shared money, categories, totals and dist gemini, app, upload, store, validate, stats, sweep, config, and served a client page over a socket)");
