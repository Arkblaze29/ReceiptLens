import express, { type ErrorRequestHandler, type Express } from "express";
import { HttpError, errorBody } from "./errors.js";

/**
 * Known body-parser rejections → safe client errors (review task-01 S1).
 * Fixed messages only: the parser's own message and `status` are never passed through.
 * `stream.*` types are server misconfiguration and deliberately fall through to 500.
 */
const PARSER_ERRORS: Record<string, { status: number; code: string; message: string }> = {
  "entity.parse.failed": { status: 400, code: "BAD_JSON", message: "Request body is not valid JSON." },
  "entity.too.large": { status: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." },
  "charset.unsupported": { status: 415, code: "UNSUPPORTED_ENCODING", message: "Request body must be UTF-8 JSON." },
  "encoding.unsupported": { status: 415, code: "UNSUPPORTED_ENCODING", message: "Unsupported Content-Encoding." },
  "entity.verify.failed": { status: 400, code: "BAD_REQUEST", message: "Request body was rejected." },
  "request.aborted": { status: 400, code: "BAD_REQUEST", message: "Request was aborted before the body was received." },
  "request.size.invalid": { status: 400, code: "BAD_REQUEST", message: "Request body size does not match Content-Length." },
  "parameters.too.many": { status: 400, code: "BAD_REQUEST", message: "Too many parameters in request body." },
};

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

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json(errorBody(err.code, err.message));
      return;
    }
    const parserError = typeof err?.type === "string" ? PARSER_ERRORS[err.type] : undefined;
    if (parserError) {
      res.status(parserError.status).json(errorBody(parserError.code, parserError.message));
      return;
    }
    console.error("Unhandled error:", err instanceof Error ? err.message : "unknown");
    res.status(500).json(errorBody("INTERNAL", "Something went wrong on the server."));
  };
  app.use(onError);

  return app;
}
