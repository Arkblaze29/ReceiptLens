// The receipts store: one JSON file, data/receipts.json. Every operation, reads included, runs through a
// single promise queue, so writes never interleave. Each write goes to receipts.json.tmp and is then renamed
// over receipts.json, so a crash mid-write leaves the previous file whole. The in-memory copy changes only
// after the rename succeeds. A missing or unreadable file is replaced by the fictional seed.
import { randomUUID } from "node:crypto";
import * as fsp from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { Receipt, ReceiptInput } from "../../../shared/types.js";
import { singaporeToday } from "./time.js";
import { receiptInputSchema, receiptSchema } from "./validate.js";

/** The filesystem calls the store makes; tests inject failures. */
export interface StoreFs {
  readFile(file: string): Promise<string>;
  writeFile(file: string, data: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  mkdir(dir: string): Promise<void>;
}

const nodeFs: StoreFs = {
  readFile: (file) => fsp.readFile(file, "utf8"),
  writeFile: (file, data) => fsp.writeFile(file, data, "utf8"),
  rename: (from, to) => fsp.rename(from, to),
  mkdir: async (dir) => {
    await fsp.mkdir(dir, { recursive: true });
  },
};

export interface Store {
  /** Newest first: by date, or the Singapore date of createdAt when there is no date; then createdAt. */
  list(): Promise<Receipt[]>;
  get(id: string): Promise<Receipt | null>;
  /** Throws ImageInUseError if another receipt already has this image. */
  create(input: ReceiptInput): Promise<Receipt>;
  /** null if there is no such receipt. Keeps id and createdAt. */
  update(id: string, input: ReceiptInput): Promise<Receipt | null>;
  /** The removed receipt (so the caller can delete its image), or null. */
  remove(id: string): Promise<Receipt | null>;
  /** Replaces everything with the seed, dated relative to today. */
  reset(): Promise<Receipt[]>;
}

/** One image file belongs to one receipt, so deleting a receipt can safely delete its image. */
export class ImageInUseError extends Error {
  constructor() {
    super("This image is already attached to another receipt.");
    this.name = "ImageInUseError";
  }
}

export interface StoreOptions {
  /** Singapore's date as YYYY-MM-DD; seed dates are relative to it. */
  today?: () => string;
  now?: () => Date;
  fs?: Partial<StoreFs>;
}

/** A seed date: `day` of this month (monthsAgo 0) or last month (1), never after today. */
export interface SeedDate {
  monthsAgo: 0 | 1;
  day: number;
}

const seedSchema = z.array(
  z.object({
    when: z.object({ monthsAgo: z.union([z.literal(0), z.literal(1)]), day: z.number().int().min(1).max(31) }),
    receipt: receiptInputSchema.omit({ date: true }),
  }),
);

const storedSchema = z.array(receiptSchema);

const pad = (n: number) => String(n).padStart(2, "0");

/** Turns a seed date into YYYY-MM-DD for `today`: clamped to the month's length and, this month, to today. */
export function materialiseSeedDate(when: SeedDate, today: string): string {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const month0 = m - 1 - when.monthsAgo; // may be -1: December of the year before
  const year = month0 < 0 ? y - 1 : y;
  const month = ((month0 % 12) + 12) % 12; // 0-based
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(when.day, lastDay, when.monthsAgo === 0 ? d : lastDay);
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

const sortKey = (r: Receipt) => r.date ?? singaporeToday(new Date(r.createdAt));

/** Newest first: by date (or the Singapore date of createdAt), then by createdAt. Shared with stats. */
export function newestFirst(a: Receipt, b: Receipt): number {
  const byDate = sortKey(b).localeCompare(sortKey(a));
  return byDate !== 0 ? byDate : b.createdAt.localeCompare(a.createdAt);
}

export function createStore(dataDir: string, seedPath: string, options: StoreOptions = {}): Store {
  const fs: StoreFs = { ...nodeFs, ...options.fs };
  const today = options.today ?? (() => singaporeToday());
  const now = options.now ?? (() => new Date());
  const file = path.join(dataDir, "receipts.json");
  const tmp = `${file}.tmp`;

  let receipts: Receipt[] | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  /** Runs `op` after every earlier operation has settled; a failure rejects only its own call. */
  function queued<T>(op: () => Promise<T>): Promise<T> {
    const result = tail.then(op);
    tail = result.catch(() => {});
    return result;
  }

  async function persist(next: Receipt[]): Promise<void> {
    await fs.mkdir(dataDir);
    await fs.writeFile(tmp, JSON.stringify(next, null, 2));
    await fs.rename(tmp, file);
    receipts = next;
  }

  async function seeded(): Promise<Receipt[]> {
    const entries = seedSchema.parse(JSON.parse(await fs.readFile(seedPath)));
    const date = today();
    return entries.map(({ when, receipt }) => ({
      id: randomUUID(),
      createdAt: now().toISOString(),
      ...receipt,
      date: materialiseSeedDate(when, date),
    }));
  }

  async function load(): Promise<Receipt[]> {
    if (receipts) return receipts;
    let raw: string | null = null;
    try {
      raw = await fs.readFile(file);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    if (raw !== null) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = undefined;
      }
      const stored = storedSchema.safeParse(parsed);
      if (stored.success) return (receipts = stored.data);
      console.warn("data/receipts.json could not be read; restoring the demo seed.");
    }
    await persist(await seeded());
    return receipts!;
  }

  const copy = <T>(v: T): T => structuredClone(v);

  function assertImageFree(all: Receipt[], imageId: string | null, exceptId?: string): void {
    if (imageId && all.some((r) => r.imageId === imageId && r.id !== exceptId)) throw new ImageInUseError();
  }

  return {
    list: () => queued(async () => copy([...(await load())].sort(newestFirst))),

    get: (id) => queued(async () => copy((await load()).find((r) => r.id === id) ?? null)),

    create: (input) =>
      queued(async () => {
        const all = await load();
        assertImageFree(all, input.imageId);
        const receipt: Receipt = { id: randomUUID(), createdAt: now().toISOString(), ...copy(input) };
        await persist([...all, receipt]);
        return copy(receipt);
      }),

    update: (id, input) =>
      queued(async () => {
        const all = await load();
        const old = all.find((r) => r.id === id);
        if (!old) return null;
        assertImageFree(all, input.imageId, id);
        const receipt: Receipt = { id, createdAt: old.createdAt, ...copy(input) };
        await persist(all.map((r) => (r.id === id ? receipt : r)));
        return copy(receipt);
      }),

    remove: (id) =>
      queued(async () => {
        const all = await load();
        const old = all.find((r) => r.id === id);
        if (!old) return null;
        await persist(all.filter((r) => r.id !== id));
        return copy(old);
      }),

    reset: () =>
      queued(async () => {
        await persist(await seeded());
        return copy([...receipts!].sort(newestFirst));
      }),
  };
}
