// Task 10: which X-Forwarded-For entry is the client. Render's hop count isn't documented, so it is configurable
// (TRUST_PROXY_HOPS, default 1) and checked on the deployed service with an opt-in endpoint that is off by default.
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { parseDebugFlag, parseTrustProxyHops } from "../src/lib/config.js";
import { baseDeps } from "./helpers.js";

describe("parseTrustProxyHops", () => {
  it("defaults to 1 hop (one reverse proxy in front of the app)", () => {
    expect(parseTrustProxyHops(undefined)).toBe(1);
    expect(parseTrustProxyHops("")).toBe(1);
    expect(parseTrustProxyHops("  ")).toBe(1);
  });

  it("accepts a whole number of hops from 0 to 5", () => {
    expect(parseTrustProxyHops("0")).toBe(0);
    expect(parseTrustProxyHops("2")).toBe(2);
    expect(parseTrustProxyHops(" 5 ")).toBe(5);
  });

  it('refuses "true" (it would trust a client-forged leftmost address) and anything else unclear', () => {
    for (const bad of ["true", "false", "yes", "-1", "6", "1.5", "1e0", "0x1", "loopback", "1,2"]) {
      expect(() => parseTrustProxyHops(bad), bad).toThrow(/TRUST_PROXY_HOPS/);
    }
  });
});

describe("parseDebugFlag", () => {
  it('only exactly "1" turns it on', () => {
    expect(parseDebugFlag("1")).toBe(true);
    for (const off of [undefined, "", "0", "true", "yes", " 1"]) expect(parseDebugFlag(off), String(off)).toBe(false);
  });
});

describe("GET /api/debug/client-ip", () => {
  const forged = "203.0.113.9, 198.51.100.7";

  it("is off by default: a JSON 404 like any unknown API path", async () => {
    const res = await request(createApp(baseDeps())).get("/api/debug/client-ip");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("with 1 trusted hop, the client is the entry the proxy appended (rightmost), not a forged one", async () => {
    const app = createApp(baseDeps({ debugClientIp: true }));
    const res = await request(app).get("/api/debug/client-ip").set("X-Forwarded-For", forged);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toEqual({ ip: "198.51.100.7", forwardedFor: forged, trustProxyHops: 1 });
  });

  it("the hop count chooses how far left to read", async () => {
    const app = createApp(baseDeps({ debugClientIp: true, trustProxyHops: 2 }));
    const res = await request(app).get("/api/debug/client-ip").set("X-Forwarded-For", forged);
    expect(res.body.ip).toBe("203.0.113.9");
    expect(res.body.trustProxyHops).toBe(2);
  });

  it("Render's chain as measured on 4 Dec (forged, client, Cloudflare, Render internal): 3 hops finds the client", async () => {
    // Documentation addresses in the same positions as the live service's header; the socket is the 3rd hop.
    const renderChain = "203.0.113.9, 198.51.100.183, 172.64.0.132, 10.0.0.59";
    const at = (hops: number) =>
      request(createApp(baseDeps({ debugClientIp: true, trustProxyHops: hops })))
        .get("/api/debug/client-ip")
        .set("X-Forwarded-For", renderChain);
    expect((await at(3)).body.ip).toBe("198.51.100.183");
    // 1 hop (the old default) picks Render's internal proxy: every user would share one scan limit.
    expect((await at(1)).body.ip).toBe("10.0.0.59");
    // One hop too many would trust the forged entry.
    expect((await at(4)).body.ip).toBe("203.0.113.9");
  });

  it("with 0 hops the header is ignored entirely", async () => {
    const app = createApp(baseDeps({ debugClientIp: true, trustProxyHops: 0 }));
    const res = await request(app).get("/api/debug/client-ip").set("X-Forwarded-For", forged);
    expect(res.body.ip).not.toBe("198.51.100.7");
    expect(res.body.ip).not.toBe("203.0.113.9");
  });

  it("without the header it reports forwardedFor as null", async () => {
    const app = createApp(baseDeps({ debugClientIp: true }));
    const res = await request(app).get("/api/debug/client-ip");
    expect(res.body.forwardedFor).toBeNull();
  });
});

describe("the scan limit follows the configured client address", () => {
  // Empty POSTs are counted before the upload is parsed (no file, so no scan and no Gemini call).
  const limits = { perMinute: 2, perDay: 100 };

  it("with 1 hop, changing only the forged leftmost entry doesn't reset the limit", async () => {
    const app = createApp(baseDeps({ scanLimits: limits }));
    const send = (xff: string) => request(app).post("/api/scan").set("X-Forwarded-For", xff);
    expect((await send("1.1.1.1, 198.51.100.7")).status).toBe(400);
    expect((await send("2.2.2.2, 198.51.100.7")).status).toBe(400);
    const third = await send("3.3.3.3, 198.51.100.7");
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe("SCAN_LIMIT");
  });

  it("different real clients (as appended by the proxy) have separate limits", async () => {
    const app = createApp(baseDeps({ scanLimits: limits }));
    const send = (client: string) => request(app).post("/api/scan").set("X-Forwarded-For", client);
    await send("198.51.100.7");
    await send("198.51.100.7");
    expect((await send("198.51.100.7")).status).toBe(429);
    expect((await send("198.51.100.8")).status).toBe(400);
  });
});
