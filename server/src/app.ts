import express, { type Express } from "express";
import { HttpError, errorHandler } from "./errors.js";

export interface AppDeps {
  /** Gemini model name reported by /api/health. */
  model: string;
  // Later tasks add: scanReceipt (Task 4), store + uploadsDir (Task 6), clientDist (Task 10).
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, model: deps.model });
  });

  // Any other /api path is a JSON 404, never an HTML page.
  app.use("/api", (req, _res, next) => {
    next(new HttpError(404, "NOT_FOUND", `No API route for ${req.method} ${req.baseUrl}${req.path}`));
  });

  app.use(errorHandler);

  return app;
}
