import type { ErrorRequestHandler } from "express";
import type { ApiError } from "../../shared/types.js";

/** An error that maps to a specific HTTP status and API error code. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function errorBody(code: string, message: string): ApiError {
  return { error: { code, message } };
}

/**
 * Known body-parser rejections → safe client errors (review task-01 S1).
 * Fixed messages only: the parser's own message and `status` are never passed through.
 * `stream.*` types are server misconfiguration and deliberately fall through to 500.
 * A Map, not a plain object, so inherited keys like "constructor" never match (review task-01-codex-2 S2).
 */
const PARSER_ERRORS = new Map<string, { status: number; code: string; message: string }>([
  ["entity.parse.failed", { status: 400, code: "BAD_JSON", message: "Request body is not valid JSON." }],
  ["entity.too.large", { status: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }],
  ["charset.unsupported", { status: 415, code: "UNSUPPORTED_ENCODING", message: "Request body must be UTF-8 JSON." }],
  ["encoding.unsupported", { status: 415, code: "UNSUPPORTED_ENCODING", message: "Unsupported Content-Encoding." }],
  ["entity.verify.failed", { status: 400, code: "BAD_REQUEST", message: "Request body was rejected." }],
  ["request.aborted", { status: 400, code: "BAD_REQUEST", message: "Request was aborted before the body was received." }],
  ["request.size.invalid", { status: 400, code: "BAD_REQUEST", message: "Request body size does not match Content-Length." }],
  ["parameters.too.many", { status: 400, code: "BAD_REQUEST", message: "Too many parameters in request body." }],
]);

export const INTERNAL_ERROR_BODY: ApiError = errorBody("INTERNAL", "Something went wrong on the server.");

/** The app's single error handler: HttpError → its status; known parser errors → table; anything else → fixed 500. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  // Part of a response (e.g. an image) already went out: never write a second body; Express closes it.
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json(errorBody(err.code, err.message));
    return;
  }
  const parserError = typeof err?.type === "string" ? PARSER_ERRORS.get(err.type) : undefined;
  if (parserError) {
    res.status(parserError.status).json(errorBody(parserError.code, parserError.message));
    return;
  }
  console.error("Unhandled error:", err instanceof Error ? err.message : "unknown");
  res.status(500).json(INTERNAL_ERROR_BODY);
};
