// Upload handling and the image-ID contract (review task-00 S1). Every filesystem access to an uploaded
// image goes through imagePath(), which only accepts server-generated IDs.
import { randomUUID } from "node:crypto";
import { mkdir, open, rm } from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import type { RequestHandler } from "express";
import { HttpError } from "../errors.js";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

const EXTENSIONS: Record<ImageMime, "jpg" | "png" | "webp"> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Identifies JPG/PNG/WebP by magic bytes. The client's filename and MIME type are never trusted. */
export function sniffImageType(buf: Buffer): ImageMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) return "image/png";
  if (buf.length >= 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

/** `<uuid-v4>.<jpg|png|webp>`, lower-case, exactly as newImageId generates it. */
export const IMAGE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/** A fresh image ID; the extension comes from the sniffed type, never from the upload's filename. */
export function newImageId(mime: ImageMime): string {
  return `${randomUUID()}.${EXTENSIONS[mime]}`;
}

/** The file path for an image ID, or null if the ID isn't one we could have generated. */
export function imagePath(uploadsDir: string, id: string): string | null {
  return IMAGE_ID_RE.test(id) ? path.join(uploadsDir, id) : null;
}

/**
 * Creates `file` exclusively and writes all of `data` (review task-04 S1). If writing or closing fails
 * after the file was created, the file is ours, so it is removed before the original error is rethrown.
 * EEXIST (or any failure to create) touches nothing: an existing file belongs to an earlier write.
 * If removal itself fails, one fixed line is logged and the partial file stays.
 */
export async function writeNewFile(file: string, data: Buffer): Promise<void> {
  const handle = await open(file, "wx");
  let closed = false;
  try {
    await handle.writeFile(data);
    closed = true; // whether close succeeds or throws, don't try to close twice
    await handle.close();
  } catch (e) {
    if (!closed) await handle.close().catch(() => {}); // never leak the file handle
    await rm(file, { force: true }).catch(() => {
      console.error(`Could not remove a partly written image: ${path.basename(file)}`);
    });
    throw e;
  }
}

/** Stores a scanned image as uploads/<imageId>, creating the folder if needed. */
export async function saveImage(uploadsDir: string, imageId: string, data: Buffer): Promise<void> {
  const file = imagePath(uploadsDir, imageId);
  if (!file) throw new Error("saveImage: not a generated image id");
  await mkdir(uploadsDir, { recursive: true });
  await writeNewFile(file, data);
}

const parseSingleImage = multer({
  storage: multer.memoryStorage(), // nothing touches disk until the scan has succeeded
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 10, parts: 11 },
}).single("image");

const TOO_LARGE = "This photo is over 10 MB. Retake it at a lower resolution or upload a screenshot.";
const BAD_UPLOAD = 'Upload one receipt photo in the "image" field.';

/**
 * Parses a multipart upload with one file in the field "image" into req.file (memory only).
 * Every parse failure becomes a fixed client error: 413 FILE_TOO_LARGE, or 400 BAD_UPLOAD for
 * extra files, a wrong field name or a malformed body. Messages never include parser detail.
 */
export const uploadImage: RequestHandler = (req, res, next) => {
  parseSingleImage(req, res, (err?: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return next(new HttpError(413, "FILE_TOO_LARGE", TOO_LARGE));
    }
    next(new HttpError(400, "BAD_UPLOAD", BAD_UPLOAD));
  });
};
