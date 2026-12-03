import path from "node:path";
import express, { type Express, type RequestHandler } from "express";
import { HttpError, errorHandler } from "./errors.js";
import type { ScanFn } from "./lib/gemini.js";
import type { Store } from "./lib/store.js";
import { receiptsRouter, type ReceiptHooks } from "./routes/receipts.js";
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
  /** Saved receipts (data/receipts.json); tests use a temp directory. */
  store: Store;
  /** The image lock (index.ts shares it with the photo clean-up); tests also replace file operations. */
  receiptHooks?: ReceiptHooks;
  /** The clock for /api/stats months; tests fix it. */
  now?: () => Date;
  /** The built client (client/dist). When set, Express serves it with a fallback for page paths. */
  clientDist?: string;
  /** Reverse proxies in front of the app (TRUST_PROXY_HOPS); req.ip, the scan limit's key, depends on it. Default 1. */
  trustProxyHops?: number;
  /** Turns on GET /api/debug/client-ip (DEBUG_CLIENT_IP=1) to check the hop count on a deployed service. Off by default. */
  debugClientIp?: boolean;
}

const LONG_CACHE = "public, max-age=31536000, immutable";
const notFound = () => new HttpError(404, "NOT_FOUND", "Nothing here. Go to the home page.");

/**
 * The built client: hashed files under assets/ are cached for a year, everything else (index.html) is
 * revalidated so a redeploy shows at once. Any GET or HEAD for a page path (no dot in its last segment) gets index.html.
 * A missing file, a refused path (dotfile, "..") or a non-GET is a JSON 404 from the handler after this.
 */
function clientRoutes(dist: string): RequestHandler[] {
  const root = path.resolve(dist);
  const indexFile = path.join(root, "index.html");
  const serveFiles = express.static(root, {
    index: false,
    setHeaders: (res, file) => {
      const inAssets = path.relative(root, file).split(path.sep)[0] === "assets";
      res.setHeader("Cache-Control", inAssets ? LONG_CACHE : "no-cache");
    },
  });
  return [
    // serve-static passes refused paths on as 4xx errors; those are plain "not found", not a 500.
    (req, res, next) =>
      serveFiles(req, res, (err?: unknown) => {
        const status = (err as { status?: unknown } | undefined)?.status;
        if (err && typeof status === "number" && status < 500) return next(notFound());
        next(err);
      }),
    (req, res, next) => {
      // A last segment with a dot (a file name, or a dotfile like /.env) is never a page.
      const last = req.path.slice(req.path.lastIndexOf("/") + 1);
      if ((req.method !== "GET" && req.method !== "HEAD") || last.includes(".")) return next();
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(indexFile, (err) => {
        if (err) next(err);
      });
    },
  ];
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  // req.ip (the scan limit's key) is the address the outermost trusted proxy saw. Never `true`: a client could
  // forge it. Render's hop count is checked after deploy with the endpoint below (NOTES.md, Task 10).
  const trustProxyHops = deps.trustProxyHops ?? 1;
  app.set("trust proxy", trustProxyHops);
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, model: deps.model });
  });
  if (deps.debugClientIp) {
    // Only the caller's own address and forwarding header; nothing about anyone else is kept or shown.
    app.get("/api/debug/client-ip", (req, res) => {
      res.set("Cache-Control", "no-store").json({
        ip: req.ip ?? null,
        forwardedFor: req.get("x-forwarded-for") ?? null,
        trustProxyHops,
      });
    });
  }

  // Before any body parser: the scan limiters must run before JSON or multipart parsing (review task-04 S2).
  // POST /api/scan never JSON-parses; other requests fall through to the JSON parser below.
  app.use("/api", scanRouter(deps));

  app.use(express.json({ limit: "1mb" }));
  app.use("/api", receiptsRouter(deps));

  // Any other /api path is a JSON 404, never an HTML page.
  app.use("/api", (req, _res, next) => {
    next(new HttpError(404, "NOT_FOUND", `No API route for ${req.method} ${req.baseUrl}${req.path}`));
  });

  if (deps.clientDist) app.use(clientRoutes(deps.clientDist));
  // Everything else, with or without a built client, is a JSON 404 in the one error shape.
  app.use((_req, _res, next) => next(notFound()));

  app.use(errorHandler);

  return app;
}
