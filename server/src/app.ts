import path from "node:path";
import express, { type Express, type NextFunction, type RequestHandler, type Response } from "express";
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

/** Headers that sending a file sets before it can still fail; a JSON error must not carry them (review task-10 S2). */
const STAGED_FILE_HEADERS = [
  "Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Cache-Control", "Last-Modified", "ETag",
] as const;

/**
 * A failed file send → a clean JSON error. A client's own failed precondition or range gets its real status;
 * any other 4xx is "not found" (or, for the static step, falls through to the page fallback). Once part of a
 * response went out, the error handler leaves it alone.
 */
function fileFailure(err: unknown, res: Response, next: NextFunction, onOther4xx: () => void) {
  if (res.headersSent) return next(err);
  for (const name of STAGED_FILE_HEADERS) res.removeHeader(name);
  const status = (err as { status?: unknown }).status;
  if (status === 412) return next(new HttpError(412, "PRECONDITION_FAILED", "The file has changed. Reload the page."));
  if (status === 416) return next(new HttpError(416, "RANGE_NOT_SATISFIABLE", "That part of the file doesn't exist."));
  if (typeof status === "number" && status < 500) return onOther4xx();
  next(err);
}

/**
 * The built client: hashed files under assets/ are cached for a year, everything else (index.html) is
 * revalidated so a redeploy shows at once. Any GET or HEAD for a page path (no dot in its last segment) gets index.html.
 * A missing file, a refused path (dotfile, "..") or a non-GET is a JSON 404 from the handler after this.
 */
function clientRoutes(dist: string): RequestHandler[] {
  const root = path.resolve(dist);
  const indexFile = path.join(root, "index.html");
  // fallthrough: false, so a failed precondition or range reaches us as an error with its status instead of
  // silently falling through with the file's headers still set; redirect: false, so a folder such as /assets
  // is never answered with Express's HTML redirect page (review task-10 S1, S2).
  const serveFiles = express.static(root, {
    index: false,
    redirect: false,
    fallthrough: false,
    setHeaders: (res, file) => {
      const inAssets = path.relative(root, file).split(path.sep)[0] === "assets";
      res.setHeader("Cache-Control", inAssets ? LONG_CACHE : "no-cache");
    },
  });
  return [
    (req, res, next) => {
      // With fallthrough off, serve-static would answer other methods with its own bare 405.
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      // A missing file, folder, dotfile or refused path (4xx) falls through to the page rule below.
      serveFiles(req, res, (err?: unknown) => (err ? fileFailure(err, res, next, () => next()) : next()));
    },
    (req, res, next) => {
      // A last segment with a dot (a file name, or a dotfile like /.env) is never a page.
      const last = req.path.slice(req.path.lastIndexOf("/") + 1);
      if ((req.method !== "GET" && req.method !== "HEAD") || last.includes(".")) return next();
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(indexFile, (err) => {
        if (err) fileFailure(err, res, next, () => next(notFound()));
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
