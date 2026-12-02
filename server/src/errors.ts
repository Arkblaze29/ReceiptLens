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
