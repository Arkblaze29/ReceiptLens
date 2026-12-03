import { readdir, rm, stat } from "node:fs/promises";
import type { Lock } from "./lock.js";
import type { Store } from "./store.js";
import { IMAGE_ID_RE, imagePath } from "./upload.js";

/** A scanned photo that no receipt uses is deleted once it is this old (Shang, 3 Dec: don't keep data we don't need). */
export const PHOTO_MAX_AGE_MS = 60 * 60 * 1000;
/** How often the clean-up runs, so an abandoned photo is gone between 60 and 70 minutes after its scan. */
export const SWEEP_EVERY_MS = 10 * 60 * 1000;

export interface SweepDeps {
  store: Store;
  uploadsDir: string;
  /** The same lock the receipts routes use, so a save can't claim a photo while it is being deleted. */
  lock: Lock;
  now?: () => Date;
}

/**
 * Deletes uploaded photos that no saved receipt uses and that were written at least an hour ago (the file's
 * modification time is its scan time). Only files named like an image id are touched. Returns the deleted names.
 */
export function sweepAbandonedPhotos({ store, uploadsDir, lock, now = () => new Date() }: SweepDeps): Promise<string[]> {
  return lock.run(async () => {
    let names: string[];
    try {
      names = await readdir(uploadsDir);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
    const used = new Set((await store.list()).map((r) => r.imageId).filter((id) => id !== null));
    const cutoff = now().getTime() - PHOTO_MAX_AGE_MS;
    const deleted: string[] = [];
    for (const name of names) {
      const file = imagePath(uploadsDir, name);
      if (!file || used.has(name) || !IMAGE_ID_RE.test(name)) continue;
      let info;
      try {
        info = await stat(file);
      } catch {
        continue; // removed meanwhile
      }
      if (!info.isFile() || info.mtimeMs > cutoff) continue;
      await rm(file, { force: true });
      deleted.push(name);
    }
    return deleted;
  });
}

/**
 * Runs `sweep` now and then every 10 minutes; returns a function that stops it. The timer doesn't keep the
 * process alive. A failure is logged by its error code only (no paths) and the next run still happens.
 */
export function startPhotoSweep(sweep: () => Promise<string[]>): () => void {
  const run = () => {
    sweep().then(
      (deleted) => {
        if (deleted.length > 0) console.log(`Photo clean-up: deleted ${deleted.length} abandoned photo(s).`);
      },
      (e: unknown) => {
        console.error("Photo clean-up failed:", (e as NodeJS.ErrnoException)?.code ?? "unknown error");
      },
    );
  };
  run();
  const timer = setInterval(run, SWEEP_EVERY_MS);
  timer.unref();
  return () => clearInterval(timer);
}
