// Task 10: Express serves the built client in production. /api/* keeps its JSON error contract; the SPA fallback
// only answers page requests, never missing assets or API paths.
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { baseDeps } from "./helpers.js";

const INDEX = "<!doctype html><title>ReceiptLens</title><div id=root></div>";
const ASSET = "console.log('fictional bundle')";

function fakeDist(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "receiptlens-dist-"));
  mkdirSync(path.join(dir, "assets"));
  writeFileSync(path.join(dir, "index.html"), INDEX);
  writeFileSync(path.join(dir, "assets", "index-AbC123.js"), ASSET);
  writeFileSync(path.join(dir, ".secret"), "hidden");
  return dir;
}

const expectJson404 = (res: request.Response) => {
  expect(res.status).toBe(404);
  expect(res.headers["content-type"]).toMatch(/application\/json/);
  expect(res.body.error.code).toBe("NOT_FOUND");
  expect(typeof res.body.error.message).toBe("string");
};

describe("serving the built client (Task 10)", () => {
  const app = createApp(baseDeps({ clientDist: fakeDist() }));

  it("GET / serves index.html, revalidated on every visit so a redeploy shows at once", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toBe(INDEX);
    expect(res.headers["cache-control"]).toBe("no-cache");
  });

  it("HEAD / answers like GET without a body", async () => {
    const res = await request(app).head("/");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
  });

  it("hashed assets are served and cached for a year", async () => {
    const res = await request(app).get("/assets/index-AbC123.js");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/javascript/);
    expect(res.text).toBe(ASSET);
    expect(res.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  });

  it("any other page path falls back to the app", async () => {
    for (const url of ["/receipts", "/dashboard/this-month", "/index.html"]) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(200);
      expect(res.text, url).toBe(INDEX);
    }
  });

  it("a missing file is a JSON 404, never index.html served as JavaScript", async () => {
    expectJson404(await request(app).get("/assets/index-gone.js"));
    expectJson404(await request(app).get("/favicon.ico"));
  });

  it("/api/* keeps the JSON contract: unknown API paths are JSON 404s, not the app page", async () => {
    // Express routing is case-insensitive, so /API/nope is still the API, not a page.
    for (const url of ["/api", "/api/", "/api/nope", "/api/receipts/x/y", "/API/nope"]) {
      expectJson404(await request(app).get(url));
    }
    const health = await request(app).get("/api/health");
    expect(health.body).toEqual({ ok: true, model: "test-model" });
  });

  it("a page-looking path that only starts with 'api' is still a page", async () => {
    const res = await request(app).get("/apiary");
    expect(res.status).toBe(200);
    expect(res.text).toBe(INDEX);
  });

  it("non-GET requests outside /api are JSON 404s", async () => {
    expectJson404(await request(app).post("/").send({}));
    expectJson404(await request(app).delete("/receipts"));
  });

  it("dotfiles and paths outside the build folder are never served", async () => {
    for (const url of [
      "/.secret",
      "/..%2f..%2fpackage.json",
      "/assets/..%2f..%2f.secret",
      "/%2e%2e/package.json",
      "/%2e%2e%2fpackage.json",
      "/assets/%2e%2e%2findex.html.js",
    ]) {
      const res = await request(app).get(url);
      expect(res.text, url).not.toContain("hidden");
      expect(res.text, url).not.toContain("receiptlens");
      expectJson404(res);
    }
  });
});

describe("without a built client (development and tests)", () => {
  const app = createApp(baseDeps());

  it("GET / is a JSON 404, so every error has the one shape", async () => {
    expectJson404(await request(app).get("/"));
  });

  it("the API still works", async () => {
    expect((await request(app).get("/api/health")).status).toBe(200);
  });
});

// Review task-10 S1/S2: every non-API answer is the page, a real file or a JSON error, never Express's redirect
// page or a JSON body still carrying a file's type, range or one-year cache headers.
describe("static edge cases (review task-10 S1, S2)", () => {
  const app = createApp(baseDeps({ clientDist: fakeDist() }));
  const ASSET_URL = "/assets/index-AbC123.js";
  // Express adds its own ETag to the JSON error body; only the file's ETag would be stale.
  const STALE = ["content-range", "accept-ranges", "last-modified"];
  const fileEtags = async () =>
    Promise.all([ASSET_URL, "/"].map(async (u) => (await request(app).get(u)).headers.etag as string));

  const expectCleanJsonError = async (res: request.Response, status: number, code: string) => {
    expect(res.status).toBe(status);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    for (const h of STALE) expect(res.headers[h], h).toBeUndefined();
    const etags = await fileEtags();
    expect(etags.every(Boolean)).toBe(true);
    expect(etags).not.toContain(res.headers.etag);
    expect(res.headers["cache-control"] ?? "").not.toMatch(/immutable/);
    if (res.body && Object.keys(res.body).length) expect(res.body.error.code).toBe(code);
  };

  it("a build folder (assets) is never redirected: GET and HEAD, plain, with a query and encoded", async () => {
    for (const url of ["/assets", "/assets?x=1", "/%61ssets"]) {
      for (const method of ["get", "head"] as const) {
        const res = await request(app)[method](url);
        expect(res.status, `${method} ${url}`).toBe(200);
        expect(res.headers.location, `${method} ${url}`).toBeUndefined();
        expect(res.headers["content-type"], `${method} ${url}`).toMatch(/text\/html/);
        if (method === "get") expect(res.text, url).toBe(INDEX);
      }
    }
  });

  it("a valid range on a file is still a 206", async () => {
    const res = await request(app).get(ASSET_URL).set("Range", "bytes=0-6");
    expect(res.status).toBe(206);
    expect(res.text).toBe(ASSET.slice(0, 7));
  });

  it("an unsatisfiable range is a clean JSON 416, on a file and on the page", async () => {
    for (const url of [ASSET_URL, "/", "/dashboard"]) {
      for (const method of ["get", "head"] as const) {
        const res = await request(app)[method](url).set("Range", "bytes=999999-");
        await expectCleanJsonError(res, 416, "RANGE_NOT_SATISFIABLE");
      }
    }
  });

  it("a failed If-Match is a clean JSON 412, on a file and on the page", async () => {
    for (const url of [ASSET_URL, "/", "/dashboard"]) {
      for (const method of ["get", "head"] as const) {
        const res = await request(app)[method](url).set("If-Match", '"not-the-etag"');
        await expectCleanJsonError(res, 412, "PRECONDITION_FAILED");
      }
    }
  });
});
