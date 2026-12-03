import { describe, it, expect, vi } from "vitest";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createStore, ImageInUseError, materialiseSeedDate, type StoreFs } from "../src/lib/store.js";
import { receiptInputSchema } from "../src/lib/validate.js";
import { SEED_PATH, input, tempDir } from "./helpers.js";

const TODAY = "2026-12-03";

async function setup(fs?: Partial<StoreFs>) {
  const dir = await tempDir();
  let tick = Date.parse("2026-12-03T02:00:00Z"); // 10:00 in Singapore, one ms later per call
  const store = createStore(dir, SEED_PATH, { today: () => TODAY, now: () => new Date(tick++), fs });
  return { dir, store, file: path.join(dir, "receipts.json") };
}

const readJson = async (file: string) => JSON.parse(await readFile(file, "utf8"));

describe("seed", () => {
  it("has 4 fictional SGD receipts across at least 3 categories, each a valid ReceiptInput", async () => {
    const { store } = await setup();
    const list = await store.list();
    expect(list).toHaveLength(4);
    expect(new Set(list.map((r) => r.category)).size).toBeGreaterThanOrEqual(3);
    for (const r of list) {
      expect(r.currency).toBe("SGD");
      expect(r.imageId).toBeNull();
      const { id: _id, createdAt: _c, ...rest } = r;
      expect(receiptInputSchema.safeParse(rest).success, r.merchant ?? "").toBe(true);
    }
  });

  it("dates fall in this month and last month relative to today, never in the future", async () => {
    const { store } = await setup();
    const dates = (await store.list()).map((r) => r.date!);
    expect(dates.some((d) => d.startsWith("2026-12-"))).toBe(true);
    expect(dates.some((d) => d.startsWith("2026-11-"))).toBe(true);
    for (const d of dates) expect(d <= TODAY).toBe(true);
  });

  it.each([
    [{ monthsAgo: 0, day: 20 }, "2027-01-01", "2027-01-01"], // clamped to today
    [{ monthsAgo: 1, day: 31 }, "2027-01-01", "2026-12-31"], // across the year boundary
    [{ monthsAgo: 1, day: 31 }, "2026-03-15", "2026-02-28"], // clamped to the month's last day
    [{ monthsAgo: 0, day: 5 }, "2026-12-03", "2026-12-03"],
    [{ monthsAgo: 1, day: 5 }, "2026-12-03", "2026-11-05"],
  ])("materialiseSeedDate(%j, %s) → %s", (when, today, expected) => {
    expect(materialiseSeedDate(when, today)).toBe(expected);
  });
});

describe("createStore", () => {
  it("a fresh directory is seeded and the file is written", async () => {
    const { store, file } = await setup();
    expect(await store.list()).toHaveLength(4);
    expect(await readJson(file)).toHaveLength(4);
  });

  it("create / get / update / remove round-trip", async () => {
    const { store, file } = await setup();
    const created = await store.create(input());
    expect(created).toMatchObject(input());
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Number.isNaN(Date.parse(created.createdAt))).toBe(false);
    expect(await store.get(created.id)).toEqual(created);

    const updated = await store.update(created.id, input({ merchant: "Renamed", totalCents: null }));
    expect(updated).toMatchObject({ id: created.id, createdAt: created.createdAt, merchant: "Renamed", totalCents: null });
    expect(await store.get(created.id)).toEqual(updated);

    expect(await store.remove(created.id)).toEqual(updated);
    expect(await store.get(created.id)).toBeNull();
    expect(await store.update(created.id, input())).toBeNull();
    expect(await store.remove(created.id)).toBeNull();
    expect(await readJson(file)).toHaveLength(4);
  });

  it("lists newest first by date, falling back to createdAt", async () => {
    const { store } = await setup();
    await store.create(input({ merchant: "Old", date: "2020-01-01" }));
    await store.create(input({ merchant: "Undated", date: null }));
    const list = await store.list();
    expect(list[0]!.merchant).toBe("Undated"); // createdAt is now, which is later than any seed date
    expect(list.at(-1)!.merchant).toBe("Old");
  });

  it("20 parallel creates all persist and the file parses", async () => {
    const { store, file } = await setup();
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.create(input({ merchant: `Shop ${i}` }))));
    expect(await store.list()).toHaveLength(24);
    expect(await readJson(file)).toHaveLength(24);
  });

  it.each([
    ["not JSON", "{oops"],
    ["not an array", '{"a":1}'],
    ["an invalid receipt", '[{"id":"x"}]'],
  ])("a corrupt file (%s) is reseeded, with one log line", async (_label, content) => {
    const { store, dir, file } = await setup();
    await writeFile(path.join(dir, "receipts.json"), content);
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await store.list()).toHaveLength(4);
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
    expect(await readJson(file)).toHaveLength(4);
  });

  it("a failed write rejects that call only; the queue keeps working", async () => {
    let failNext = false;
    const { store, file } = await setup({
      writeFile: async (f, data) => {
        if (failNext) {
          failNext = false;
          throw new Error("disk full");
        }
        await writeFile(f, data);
      },
    });
    await store.list(); // seed first
    failNext = true;
    await expect(store.create(input({ merchant: "Lost" }))).rejects.toThrow("disk full");
    const kept = await store.create(input({ merchant: "Kept" }));
    const names = (await store.list()).map((r) => r.merchant);
    expect(names).toContain("Kept");
    expect(names).not.toContain("Lost");
    expect((await readJson(file)).map((r: { id: string }) => r.id)).toContain(kept.id);
  });

  it("a failed rename leaves the previous file intact", async () => {
    let failRename = false;
    const { store, file } = await setup({
      rename: async (from, to) => {
        if (failRename) throw new Error("rename failed");
        const { rename } = await import("node:fs/promises");
        await rename(from, to);
      },
    });
    await store.list();
    failRename = true;
    await expect(store.create(input())).rejects.toThrow("rename failed");
    expect(await readJson(file)).toHaveLength(4);
    failRename = false;
    expect(await store.list()).toHaveLength(4); // memory never ran ahead of the file
  });

  it("reset() racing 5 creates leaves a parseable file with 4 + the creates queued after it", async () => {
    const { store, file } = await setup();
    await store.list();
    const before = [store.create(input()), store.create(input())];
    const reset = store.reset();
    const after = [store.create(input()), store.create(input()), store.create(input())];
    await Promise.all([...before, reset, ...after]);
    expect(await readJson(file)).toHaveLength(7);
    expect(await store.list()).toHaveLength(7);
  });

  it("reset() restores the 4 seed receipts and returns them", async () => {
    const { store } = await setup();
    await store.create(input());
    const seeded = await store.reset();
    expect(seeded).toHaveLength(4);
    expect(await store.list()).toHaveLength(4);
  });

  it("an image can belong to only one receipt", async () => {
    const { store } = await setup();
    const imageId = "0b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png";
    const first = await store.create(input({ imageId }));
    await expect(store.create(input({ imageId }))).rejects.toBeInstanceOf(ImageInUseError);
    const other = await store.create(input());
    await expect(store.update(other.id, input({ imageId }))).rejects.toBeInstanceOf(ImageInUseError);
    expect(await store.update(first.id, input({ imageId, merchant: "Same image" }))).toMatchObject({ imageId });
  });

  it("returned receipts are copies: mutating one doesn't change the store", async () => {
    const { store } = await setup();
    const r = await store.create(input());
    r.merchant = "mutated";
    (await store.list())[0]!.items.push({ name: "x", quantity: null, unitPriceCents: null, totalCents: 1 });
    const again = await store.get(r.id);
    expect(again!.merchant).toBe("Test Shop");
    expect(again!.items).toHaveLength(1);
  });
});
