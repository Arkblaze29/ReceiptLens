import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { HttpError } from "../errors.js";
import { normaliseExtraction, ScanError, type ScanErrorCode, type ScanFn } from "../lib/gemini.js";
import { newImageId, saveImage, sniffImageType, uploadImage } from "../lib/upload.js";
import { singaporeToday } from "../lib/time.js";
import type { ScanResult } from "../../../shared/types.js";

export interface ScanLimits {
  perMinute: number;
  perDay: number;
}

/** Per client IP; protects the shared demo's Gemini quota (Shang, 2 Dec). */
export const DEFAULT_SCAN_LIMITS: ScanLimits = { perMinute: 8, perDay: 60 };

const SCAN_ERROR_STATUS: Record<ScanErrorCode, number> = {
  RATE_LIMITED: 429,
  AI_UNAVAILABLE: 503,
  AI_TIMEOUT: 504,
  AI_BAD_OUTPUT: 502,
};

const UNSUPPORTED_TYPE =
  "Only JPG, PNG or WebP photos are supported. iPhone HEIC photos: set the camera to Most Compatible " +
  "(Settings → Camera → Formats) or upload a screenshot.";

/** One limiter per window; both answer 429 SCAN_LIMIT in the standard error shape. */
function scanLimiter(windowMs: number, limit: number, message: string): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new HttpError(429, "SCAN_LIMIT", message)),
  });
}

/**
 * POST /api/scan: rate limit → parse one image into memory → check magic bytes → Gemini →
 * normalise → only then write the image to uploads/<imageId>. Failures before the write never touch
 * disk; a failed write removes its own partial file (it can still answer 500, with the fixed body).
 */
export function scanRouter(deps: { scanReceipt: ScanFn; uploadsDir: string; scanLimits?: ScanLimits }): Router {
  const limits = deps.scanLimits ?? DEFAULT_SCAN_LIMITS;
  const router = Router();

  router.post(
    "/scan",
    // Limits run before the body is parsed, so oversized or rejected uploads count too.
    scanLimiter(60_000, limits.perMinute, "Too many scans from this device. Wait a minute and try again."),
    scanLimiter(24 * 60 * 60_000, limits.perDay, "Daily scan limit for this demo reached. Please try again tomorrow."),
    uploadImage,
    async (req, res) => {
      const file = req.file;
      if (!file) throw new HttpError(400, "NO_FILE", "Choose a receipt photo to upload.");

      const mime = sniffImageType(file.buffer);
      if (!mime) throw new HttpError(415, "UNSUPPORTED_TYPE", UNSUPPORTED_TYPE);

      let scan;
      try {
        scan = normaliseExtraction(await deps.scanReceipt(file.buffer, mime), singaporeToday());
      } catch (e) {
        if (e instanceof ScanError) throw new HttpError(SCAN_ERROR_STATUS[e.code], e.code, e.message);
        throw e; // unknown → errorHandler's fixed 500
      }

      if (scan.unreadable) {
        throw new HttpError(
          422,
          "UNREADABLE",
          `Couldn't read this receipt: ${(scan.issue ?? "").replace(/[\s.]+$/, "")}. Retake the photo in good light or enter it manually.`,
        );
      }

      const imageId = newImageId(mime);
      await saveImage(deps.uploadsDir, imageId, file.buffer); // a failed write cleans up after itself

      const body: ScanResult = {
        extraction: scan.extraction,
        totalsCheck: scan.totalsCheck,
        warnings: scan.warnings,
        suggestedCategory: scan.suggestedCategory,
        imageId,
      };
      res.json(body);
    },
  );

  return router;
}
