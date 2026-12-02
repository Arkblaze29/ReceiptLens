/** Every API error response has this shape. */
export interface ApiError {
  error: { code: string; message: string };
}
