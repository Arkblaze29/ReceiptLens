// Abandoned scan photos (no receipt points to them) are deleted once they are an hour old (Shang, 3 Dec).
import { existsSync } from "node:fs";
import { mkdir, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLock } from "../src/lib/lock.js";
import { createStore } from "../src/lib/store.js";
import { PHOTO_MAX_AGE_MS, startPhotoSweep, sweepAbandonedPhotos } from "../src/lib/sweep.js";
import { SEED_PATH, input, tempDir } from "./helpers.js";

const NOW = new Date("2026-12-03T12:00:00Z");
const MIN = 60_000;
const id = (n: number, ext = "jpg") => `0b6f5a3e-1c2d-4e5f-8a9b-${String(n).padStart(12, "0")}.${ext}`;

async function setup() {
  const uploadsDir = path.join(await tempDir(), "uploads");
  await mkdir(uploadsDir);
  const store = createStore(await tempDir(), SEED_PATH);
  const lock = createLock();
  /** Writes a photo whose modification time is `ageMs` before NOW. */
  const photo = async (name: string, ageMs: number) => {
    const file = path.join(uploadsDir, name);
    await writeFile(file, "x");
    const t = new Date(NOW.getTime() - ageMs);
    await utimes(file, t, t);
    return file;
  };
  const sweep = () => sweepAbandonedPhotos({ store, uploadsDir, lock, now: () => NOW });
  return { uploadsDir, store, lock, photo, sweep };
}

describe("sweepAbandonedPhotos", () => {
  it("the limit is one hour", () => {
    expect(PHOTO_MAX_AGE_MS).toBe(60 * MIN);
  });

  it("deletes a photo no receipt uses once it is an hour old, and keeps a younger one", async () => {
    const { photo, sweep } = await setup();
    const old = await photo(id(1), 60 * MIN);
    const young = await photo(id(2), 60 * MIN - 1000);
    expect(await sweep()).toEqual([id(1)]);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(young)).toBe(true);
  });

  it("never deletes a photo a saved receipt uses, however old", async () => {
    const { photo, store, sweep } = await setup();
    const kept = await photo(id(3, "png"), 24 * 60 * MIN);
    await store.create(input({ imageId: id(3, "png") }));
    expect(await sweep()).toEqual([]);
    expect(existsSync(kept)).toBe(true);
  });

  it("leaves files that aren't named like an image id alone", async () => {
    const { photo, sweep } = await setup();
    const other = await photo("notes.txt", 24 * 60 * MIN);
    const dotted = await photo(`${id(4)}.tmp`, 24 * 60 * MIN);
    expect(await sweep()).toEqual([]);
    expect(existsSync(other) && existsSync(dotted)).toBe(true);
  });

  it("a missing uploads folder is not an error", async () => {
    const store = createStore(await tempDir(), SEED_PATH);
    const uploadsDir = path.join(await tempDir(), "never-created");
    await expect(sweepAbandonedPhotos({ store, uploadsDir, lock: createLock(), now: () => NOW })).resolves.toEqual([]);
  });

  it("waits for the image lock, so a save that claims the photo first keeps it", async () => {
    const { photo, store, lock, sweep } = await setup();
    const file = await photo(id(5), 2 * 60 * MIN);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let started!: () => void;
    const running = new Promise<void>((r) => (started = r));
    // A save holds the lock (as POST /receipts does) and attaches the old photo.
    const saving = lock.run(async () => {
      started();
      await held;
      return store.create(input({ imageId: id(5) }));
    });
    await running; // the save is inside the lock, so nothing else is queued yet
    expect(lock.waiting).toBe(0);
    const swept = sweep();
    await vi.waitFor(() => expect(lock.waiting).toBe(1)); // the sweep is queued, not running
    expect(existsSync(file)).toBe(true);
    release();
    await saving;
    expect(await swept).toEqual([]);
    expect(existsSync(file)).toBe(true);
  });
});

describe("startPhotoSweep", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sweeps at start-up and every 10 minutes until stopped", async () => {
    vi.useFakeTimers();
    const sweep = vi.fn(async () => []);
    const stop = startPhotoSweep(sweep);
    expect(sweep).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(sweep).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(30 * MIN);
    expect(sweep).toHaveBeenCalledTimes(2);
  });

  it("a failed sweep is logged without its details and the next one still runs", async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const sweep = vi.fn(async (): Promise<string[]> => {
      throw Object.assign(new Error("EACCES: C:\\secret\\path"), { code: "EACCES" });
    });
    const stop = startPhotoSweep(sweep);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(sweep).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledWith("Photo clean-up failed:", "EACCES");
    expect(JSON.stringify(error.mock.calls)).not.toContain("secret");
    stop();
    error.mockRestore();
  });
});
