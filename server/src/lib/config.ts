// Settings read from the environment at start-up. A bad value stops the server with a clear message rather
// than running with a guess.

/**
 * TRUST_PROXY_HOPS: how many reverse proxies sit in front of the app, so `req.ip` (the scan limit's key) is the
 * address the outermost of them saw. Default 1. Render doesn't document its hop count, so it is checked on the
 * deployed service (NOTES.md). `true` is refused: it would trust the leftmost entry, which any client can forge.
 */
export function parseTrustProxyHops(raw: string | undefined): number {
  const value = raw?.trim() ?? "";
  if (value === "") return 1;
  if (!/^[0-5]$/.test(value)) {
    throw new Error(`TRUST_PROXY_HOPS must be a whole number from 0 to 5 (got "${value.slice(0, 20)}").`);
  }
  return Number(value);
}

/** DEBUG_CLIENT_IP: only exactly "1" turns the client-address check endpoint on. */
export const parseDebugFlag = (raw: string | undefined): boolean => raw === "1";
