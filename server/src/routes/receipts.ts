import { Router } from "express";
import { readdir, rm, stat } from "node:fs/promises";
import { HttpError } from "../errors.js";
import { createLock, type Lock } from "../lib/lock.js";
import { ImageInUseError, type Store } from "../lib/store.js";
import { IMAGE_ID_RE, imagePath } from "../lib/upload.js";
import { parseReceiptInput } from "../lib/validate.js";
import { computeStats, STATS_RANGES } from "../lib/stats.js";
import { receiptsToCsv } from "../lib/csv.js";
import type { ReceiptInput, StatsRange } from "../../../shared/types.js";

const notFound = () => new HttpError(404, "NOT_FOUND", "No receipt with that id.");
const NO_IMAGE = () => new HttpError(404, "NOT_FOUND", "No image with that id.");

const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/**
 * Headers send stages for the image after its own stat, before it opens the file (Codex task-06-codex-2 S2).
 * If sending fails before any byte goes out, they are removed so the error answers as plain JSON.
 */
const STAGED_IMAGE_HEADERS = [
  "Content-Type", "Content-Length", "Content-Range", "Accept-Ranges",
  "Cache-Control", "Last-Modified", "ETag", "X-Content-Type-Options",
] as const;

/** Filesystem calls on uploaded images; tests replace them to force exact interleavings. */
export interface ImageFiles {
  /** True if the path is an existing regular file. */
  exists(file: string): Promise<boolean>;
  /** Removes the file; a missing file is fine. */
  remove(file: string): Promise<void>;
}

export interface ReceiptHooks {
  lock?: Lock;
  files?: Partial<ImageFiles>;
}

const nodeImageFiles: ImageFiles = {
  exists: async (file) => {
    try {
      return (await stat(file)).isFile();
    } catch {
      return false;
    }
  },
  remove: (file) => rm(file, { force: true }),
};

/**
 * Receipts CRUD, images and the demo reset. Mounted after express.json.
 * Validation failures are 400 VALIDATION_ERROR with "<field>: <problem>" from the first issue.
 */
export function receiptsRouter(deps: {
  store: Store;
  uploadsDir: string;
  receiptHooks?: ReceiptHooks;
  now?: () => Date;
}): Router {
  const { store, uploadsDir } = deps;
  const files: ImageFiles = { ...nodeImageFiles, ...deps.receiptHooks?.files };
  /**
   * Every request that claims or releases an image (save, update, delete, reset) runs its image check, its
   * store change and its file cleanup under this one lock, so a new owner is never admitted while an earlier
   * removal is pending (Codex task-06 S1). Reads don't take it.
   */
  const imageLock = deps.receiptHooks?.lock ?? createLock();
  const router = Router();

  const isFile = (file: string | null) => (file ? files.exists(file) : Promise.resolve(false));
  /** Only ever called with a validated image id. */
  const removeImage = async (imageId: string | null) => {
    const file = imageId ? imagePath(uploadsDir, imageId) : null;
    if (file) await files.remove(file);
  };

  /** Validates the body, and that an attached image was actually uploaded. */
  async function validBody(body: unknown): Promise<ReceiptInput> {
    const parsed = parseReceiptInput(body);
    if (!parsed.ok) throw new HttpError(400, "VALIDATION_ERROR", parsed.message);
    const { imageId } = parsed.value;
    if (imageId && !(await isFile(imagePath(uploadsDir, imageId)))) {
      throw new HttpError(400, "VALIDATION_ERROR", "imageId: no uploaded image with this id; scan the receipt again");
    }
    return parsed.value;
  }

  async function saving<T>(op: () => Promise<T>): Promise<T> {
    try {
      return await op();
    } catch (e) {
      if (e instanceof ImageInUseError) throw new HttpError(409, "IMAGE_IN_USE", e.message);
      throw e;
    }
  }

  /** GET /api/stats?range=this-month|last-month|all (exactly one, exact spelling). */
  router.get("/stats", async (req, res) => {
    const range = req.query.range;
    if (typeof range !== "string" || !(STATS_RANGES as readonly string[]).includes(range)) {
      throw new HttpError(400, "VALIDATION_ERROR", `range: must be one of ${STATS_RANGES.join(", ")}`);
    }
    res.json(computeStats(await store.list(), range as StatsRange, (deps.now ?? (() => new Date()))()));
  });

  router.get("/receipts", async (_req, res) => {
    res.json(await store.list());
  });

  /** Every receipt, newest first, as a spreadsheet download. Headers are set only once the store has answered. */
  router.get("/receipts.csv", async (_req, res) => {
    const csv = receiptsToCsv(await store.list());
    res
      .set({
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="receiptlens-receipts.csv"',
        "Cache-Control": "no-store",
      })
      .send(csv);
  });

  router.get("/receipts/:id", async (req, res) => {
    const receipt = await store.get(req.params.id);
    if (!receipt) throw notFound();
    res.json(receipt);
  });

  router.post("/receipts", async (req, res) => {
    const created = await imageLock.run(async () => {
      const input = await validBody(req.body);
      return saving(() => store.create(input));
    });
    res.status(201).json(created);
  });

  router.put("/receipts/:id", async (req, res) => {
    const receipt = await imageLock.run(async () => {
      const input = await validBody(req.body);
      return saving(() => store.update(req.params.id, input));
    });
    if (!receipt) throw notFound();
    res.json(receipt);
  });

  router.delete("/receipts/:id", async (req, res) => {
    const removed = await imageLock.run(async () => {
      const old = await store.remove(req.params.id);
      if (old) await removeImage(old.imageId);
      return old;
    });
    if (!removed) throw notFound();
    res.status(204).end();
  });

  /** Restores the fictional seed and deletes every uploaded image (files named like an image id only). */
  router.post("/demo/reset", async (_req, res) => {
    const seeded = await imageLock.run(async () => {
      const list = await store.reset();
      let names: string[] = [];
      try {
        names = await readdir(uploadsDir);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      }
      // Wait for every removal, even after one fails, before the lock is released.
      const results = await Promise.allSettled(names.filter((n) => IMAGE_ID_RE.test(n)).map((n) => removeImage(n)));
      const failed = results.find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
      return list;
    });
    res.json(seeded);
  });

  /** Only ids the server could have generated reach the filesystem (review task-00 S1). */
  router.get("/images/:id", async (req, res, next) => {
    const id = req.params.id;
    const file = imagePath(uploadsDir, id);
    if (!file || !(await isFile(file))) throw NO_IMAGE();
    const ext = id.slice(id.lastIndexOf(".") + 1) as keyof typeof MIME;
    res.sendFile(file, { headers: { "Content-Type": MIME[ext], "X-Content-Type-Options": "nosniff" } }, (err) => {
      if (!err) return;
      if (res.headersSent) return next(err); // mid-stream: the error handler leaves the response alone
      for (const name of STAGED_IMAGE_HEADERS) res.removeHeader(name);
      // The file went away after the check (a delete or reset in between): same 404 as a missing file.
      const gone = (err as NodeJS.ErrnoException).code === "ENOENT" || (err as { status?: number }).status === 404;
      next(gone ? NO_IMAGE() : err);
    });
  });

  return router;
}
