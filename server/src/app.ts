import express, { type Express } from "express";
import { HttpError, errorHandler } from "./errors.js";
import type { ScanFn } from "./lib/gemini.js";
import { scanRouter, type ScanLimits } from "./routes/scan.js";

export interface AppDeps {
  /** Gemini model name reported by /api/health. */
  model: string;
  /** Reads a receipt image; tests inject a fake, so they never call Gemini. */
  scanReceipt: ScanFn;
  /** Where scanned images are stored as <imageId>. */
  uploadsDir: string;
  /** Per-IP scan limits; defaults to 8/minute and 60/day. */
  scanLimits?: ScanLimits;
  // Later tasks add: store (Task 6), clientDist (Task 10).
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  // Render sits behind one proxy hop; req.ip (used by the scan rate limit) is then the client's address.
  app.set("trust proxy", 1);
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, model: deps.model });
  });

  // Before any body parser: the scan limiters must run before JSON or multipart parsing (review task-04 S2).
  // POST /api/scan never JSON-parses; other requests fall through to the JSON parser below.
  app.use("/api", scanRouter(deps));

  app.use(express.json({ limit: "1mb" }));

  // Any other /api path is a JSON 404, never an HTML page.
  app.use("/api", (req, _res, next) => {
    next(new HttpError(404, "NOT_FOUND", `No API route for ${req.method} ${req.baseUrl}${req.path}`));
  });

  app.use(errorHandler);

  return app;
}
