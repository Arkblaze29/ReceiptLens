import { Router } from "express";
import { readdir, rm, stat } from "node:fs/promises";
import { HttpError } from "../errors.js";
import { ImageInUseError, type Store } from "../lib/store.js";
import { IMAGE_ID_RE, imagePath } from "../lib/upload.js";
import { parseReceiptInput } from "../lib/validate.js";
import type { ReceiptInput } from "../../../shared/types.js";

const notFound = () => new HttpError(404, "NOT_FOUND", "No receipt with that id.");
const NO_IMAGE = () => new HttpError(404, "NOT_FOUND", "No image with that id.");

const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

async function isFile(file: string | null): Promise<boolean> {
  if (!file) return false;
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

/** Removes an uploaded image; a missing file is fine. Only ever called with a validated image id. */
async function removeImage(uploadsDir: string, imageId: string | null): Promise<void> {
  const file = imageId ? imagePath(uploadsDir, imageId) : null;
  if (file) await rm(file, { force: true });
}

/**
 * Receipts CRUD, images and the demo reset. Mounted after express.json.
 * Validation failures are 400 VALIDATION_ERROR with "<field>: <problem>" from the first issue.
 */
export function receiptsRouter(deps: { store: Store; uploadsDir: string }): Router {
  const { store, uploadsDir } = deps;
  const router = Router();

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

  router.get("/receipts", async (_req, res) => {
    res.json(await store.list());
  });

  router.get("/receipts/:id", async (req, res) => {
    const receipt = await store.get(req.params.id);
    if (!receipt) throw notFound();
    res.json(receipt);
  });

  router.post("/receipts", async (req, res) => {
    const input = await validBody(req.body);
    res.status(201).json(await saving(() => store.create(input)));
  });

  router.put("/receipts/:id", async (req, res) => {
    const input = await validBody(req.body);
    const receipt = await saving(() => store.update(req.params.id, input));
    if (!receipt) throw notFound();
    res.json(receipt);
  });

  router.delete("/receipts/:id", async (req, res) => {
    const removed = await store.remove(req.params.id);
    if (!removed) throw notFound();
    await removeImage(uploadsDir, removed.imageId);
    res.status(204).end();
  });

  /** Restores the fictional seed and deletes every uploaded image (files named like an image id only). */
  router.post("/demo/reset", async (_req, res) => {
    const seeded = await store.reset();
    let names: string[] = [];
    try {
      names = await readdir(uploadsDir);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    await Promise.all(names.filter((n) => IMAGE_ID_RE.test(n)).map((n) => removeImage(uploadsDir, n)));
    res.json(seeded);
  });

  /** Only ids the server could have generated reach the filesystem (review task-00 S1). */
  router.get("/images/:id", async (req, res) => {
    const id = req.params.id;
    const file = imagePath(uploadsDir, id);
    if (!file || !(await isFile(file))) throw NO_IMAGE();
    const ext = id.slice(id.lastIndexOf(".") + 1) as keyof typeof MIME;
    res.set("X-Content-Type-Options", "nosniff");
    res.type(MIME[ext]);
    res.sendFile(file);
  });

  return router;
}
