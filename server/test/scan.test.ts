import { describe, it, expect, vi, afterEach } from "vitest";
import request from "supertest";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createApp } from "../src/app.js";
import { ScanError, type ScanFn } from "../src/lib/gemini.js";
import { IMAGE_ID_RE, MAX_UPLOAD_BYTES, imagePath, sniffImageType } from "../src/lib/upload.js";
import { singaporeToday } from "../src/lib/time.js";
import { baseDeps, tempDir } from "./helpers.js";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x40, 0, 0, 0]), Buffer.from("WEBPVP8 "), Buffer.alloc(64)]);
const HEIC = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypheic"), Buffer.alloc(64)]);
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(64)]);
const GIF = Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(64)]);

const goodRaw = {
  readable: true,
  issue: null,
  merchant: "Greenleaf Mart",
  date: "2026-11-28",
  currency: "SGD",
  items: [{ name: "Apples", quantity: 1, unit_price: "4.50", total: "4.50" }],
  subtotal: null,
  tax: null,
  total: "4.50",
  payment_method: "Cash",
};

async function setup(scanReceipt: ScanFn = async () => goodRaw, extra: Parameters<typeof baseDeps>[0] = {}) {
  const uploadsDir = await tempDir();
  const scanner = vi.fn(scanReceipt);
  const app = createApp(baseDeps({ scanReceipt: scanner, uploadsDir, ...extra }));
  return { app, uploadsDir, scanner };
}

const upload = (app: Parameters<typeof request>[0], buf: Buffer, filename = "receipt.png", contentType = "image/png") =>
  request(app).post("/api/scan").attach("image", buf, { filename, contentType });

describe("sniffImageType", () => {
  it.each([
    ["PNG", PNG, "image/png"],
    ["JPEG", JPEG, "image/jpeg"],
    ["WebP", WEBP, "image/webp"],
    ["HEIC", HEIC, null],
    ["PDF", PDF, null],
    ["GIF", GIF, null],
    ["empty", Buffer.alloc(0), null],
    ["RIFF but not WebP (WAV)", Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVE")]), null],
    ["truncated PNG signature", PNG.subarray(0, 5), null],
  ] as const)("%s → %s", (_name, buf, expected) => {
    expect(sniffImageType(buf)).toBe(expected);
  });
});

describe("imagePath / IMAGE_ID_RE", () => {
  const dir = path.resolve("/uploads");
  const id = "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b.png";

  it("valid id → path inside the uploads dir", () => {
    expect(imagePath(dir, id)).toBe(path.join(dir, id));
  });

  it.each([
    "../x.png",
    "..\\x.png",
    "abc",
    "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b.gif",
    "3F2B8C1E-9A4D-4E6F-8B2A-1C3D5E7F9A0B.png", // upper-case: we only ever generate lower-case
    "3f2b8c1e-9a4d-1e6f-8b2a-1c3d5e7f9a0b.png", // not v4
    `${id}/../../etc.png`,
    `${id}\n`,
    "",
  ])("rejects %j", (bad) => {
    expect(IMAGE_ID_RE.test(bad)).toBe(false);
    expect(imagePath(dir, bad)).toBeNull();
  });
});

describe("singaporeToday", () => {
  it("uses Singapore's date, not UTC's", () => {
    expect(singaporeToday(new Date("2026-12-02T16:30:00Z"))).toBe("2026-12-03"); // 00:30 in Singapore
    expect(singaporeToday(new Date("2026-12-02T15:59:59Z"))).toBe("2026-12-02");
    expect(singaporeToday(new Date("2026-12-31T16:00:00Z"))).toBe("2027-01-01");
  });
});

describe("POST /api/scan", () => {
  afterEach(() => vi.useRealTimers());

  it("valid PNG → 200 ScanResult; image stored under a generated id", async () => {
    const { app, uploadsDir, scanner } = await setup();
    const res = await upload(app, PNG);
    expect(res.status).toBe(200);
    expect(res.body.imageId).toMatch(IMAGE_ID_RE);
    expect(res.body.imageId.endsWith(".png")).toBe(true);
    expect(res.body.extraction).toMatchObject({ merchant: "Greenleaf Mart", totalCents: 450, currency: "SGD" });
    expect(res.body.totalsCheck.status).toBe("match");
    expect(res.body.suggestedCategory).toBe("Other");
    expect(res.body.warnings).toEqual([]);
    expect(Object.keys(res.body).sort()).toEqual(["extraction", "imageId", "suggestedCategory", "totalsCheck", "warnings"]);
    expect(await readdir(uploadsDir)).toEqual([res.body.imageId]);
    expect(await readFile(path.join(uploadsDir, res.body.imageId))).toEqual(PNG);
    // The scanner gets the sniffed type, not the client's claim.
    expect(scanner).toHaveBeenCalledWith(expect.any(Buffer), "image/png");
  });

  it("the extension comes from the bytes, not the client's filename or MIME", async () => {
    const { app, scanner } = await setup();
    const res = await upload(app, JPEG, "photo.png", "image/png");
    expect(res.status).toBe(200);
    expect(res.body.imageId.endsWith(".jpg")).toBe(true);
    expect(scanner).toHaveBeenCalledWith(expect.any(Buffer), "image/jpeg");
  });

  it("WebP is accepted", async () => {
    const { app } = await setup();
    const res = await upload(app, WEBP, "r.webp", "image/webp");
    expect(res.status).toBe(200);
    expect(res.body.imageId.endsWith(".webp")).toBe(true);
  });

  it("filename ../../evil.png → stored name is still a generated UUID, nothing written outside", async () => {
    const { app, uploadsDir } = await setup();
    const res = await upload(app, PNG, "../../evil.png");
    expect(res.status).toBe(200);
    expect(res.body.imageId).toMatch(IMAGE_ID_RE);
    expect(await readdir(uploadsDir)).toEqual([res.body.imageId]);
    expect(await readdir(path.dirname(uploadsDir))).not.toContain("evil.png");
  });

  it("no file → 400 NO_FILE", async () => {
    const { app, scanner } = await setup();
    const res = await request(app).post("/api/scan").field("note", "hi");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("NO_FILE");
    expect(scanner).not.toHaveBeenCalled();
  });

  it("JSON body instead of multipart → 400 NO_FILE", async () => {
    const { app } = await setup();
    const res = await request(app).post("/api/scan").send({ image: "x" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("NO_FILE");
  });

  it.each([
    ["HEIC sent as image/jpeg", HEIC, "IMG_0001.jpg", "image/jpeg"],
    ["a .jpg that is really a PDF", PDF, "receipt.jpg", "image/jpeg"],
    ["GIF", GIF, "r.gif", "image/gif"],
    ["an empty file", Buffer.alloc(0), "r.png", "image/png"],
  ])("%s → 415 UNSUPPORTED_TYPE, nothing written, scanner not called", async (_why, buf, name, type) => {
    const { app, uploadsDir, scanner } = await setup();
    const res = await upload(app, buf, name, type);
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe("UNSUPPORTED_TYPE");
    expect(res.body.error.message).toMatch(/HEIC/);
    expect(res.body.error.message).toMatch(/Most Compatible/);
    expect(res.body.error.message).toMatch(/screenshot/);
    expect(await readdir(uploadsDir)).toEqual([]);
    expect(scanner).not.toHaveBeenCalled();
  });

  it("11 MB file → 413 FILE_TOO_LARGE, nothing written", async () => {
    const { app, uploadsDir, scanner } = await setup();
    const big = Buffer.concat([PNG, Buffer.alloc(11 * 1024 * 1024)]);
    const res = await upload(app, big);
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("FILE_TOO_LARGE");
    expect(await readdir(uploadsDir)).toEqual([]);
    expect(scanner).not.toHaveBeenCalled();
  });

  it("exactly 10 MB is accepted", async () => {
    const { app } = await setup();
    const exact = Buffer.concat([PNG, Buffer.alloc(MAX_UPLOAD_BYTES - PNG.length)]);
    expect(exact.length).toBe(10 * 1024 * 1024);
    expect((await upload(app, exact)).status).toBe(200);
  });

  it("two files → 400 BAD_UPLOAD", async () => {
    const { app, scanner } = await setup();
    const res = await request(app)
      .post("/api/scan")
      .attach("image", PNG, { filename: "a.png", contentType: "image/png" })
      .attach("image", PNG, { filename: "b.png", contentType: "image/png" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_UPLOAD");
    expect(scanner).not.toHaveBeenCalled();
  });

  it("file in the wrong field → 400 BAD_UPLOAD", async () => {
    const { app } = await setup();
    const res = await request(app).post("/api/scan").attach("photo", PNG, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_UPLOAD");
  });

  it("malformed multipart body → 400 BAD_UPLOAD, not 500", async () => {
    const { app } = await setup();
    const res = await request(app)
      .post("/api/scan")
      .set("Content-Type", "multipart/form-data; boundary=XYZ")
      .send("--XYZ\r\nContent-Disposition: form-data; name=\"image\"; filename=\"a.png\"\r\n\r\nabc");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_UPLOAD");
  });

  it("unreadable receipt → 422 UNREADABLE with the issue, no image kept", async () => {
    const { app, uploadsDir } = await setup(async () => ({ readable: false, issue: "too blurry", items: [] }));
    const res = await upload(app, PNG);
    expect(res.status).toBe(422);
    expect(res.body.error).toEqual({
      code: "UNREADABLE",
      message: "Couldn't read this receipt: too blurry. Retake the photo in good light or enter it manually.",
    });
    expect(await readdir(uploadsDir)).toEqual([]);
  });

  it("an issue ending in a full stop doesn't give a doubled '..' (Task 5 live scan)", async () => {
    const { app } = await setup(async () => ({ readable: false, issue: "The image is too blurry. ", items: [] }));
    const res = await upload(app, PNG);
    expect(res.body.error.message).toBe(
      "Couldn't read this receipt: The image is too blurry. Retake the photo in good light or enter it manually.",
    );
  });

  it.each([
    ["RATE_LIMITED", 429],
    ["AI_UNAVAILABLE", 503],
    ["AI_TIMEOUT", 504],
    ["AI_BAD_OUTPUT", 502],
  ] as const)("scanner throws ScanError %s → %i with a 'try again' message, no image kept", async (code, status) => {
    const { app, uploadsDir } = await setup(async () => {
      throw new ScanError(code);
    });
    const res = await upload(app, PNG);
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
    expect(res.body.error.message).toMatch(/try again/i);
    expect(await readdir(uploadsDir)).toEqual([]);
  });

  it("scanner output with the wrong shape → 502 AI_BAD_OUTPUT", async () => {
    const { app, uploadsDir } = await setup(async () => ({ items: "x" }));
    const res = await upload(app, PNG);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("AI_BAD_OUTPUT");
    expect(await readdir(uploadsDir)).toEqual([]);
  });

  it("scanner throws a plain Error → 500 INTERNAL, fixed message, detail not leaked (task-01 S1)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { app } = await setup(async () => {
      throw new Error("secret-detail");
    });
    const res = await upload(app, PNG);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "INTERNAL", message: "Something went wrong on the server." } });
    expect(res.text).not.toContain("secret-detail");
  });

  it("passes Singapore's date as today (no false 'future' warning just after midnight SGT)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T16:30:00Z")); // 3 Dec, 00:30 in Singapore; still 2 Dec in UTC
    const { app } = await setup(async () => ({ ...goodRaw, date: "2026-12-03" }));
    const res = await upload(app, PNG);
    expect(res.status).toBe(200);
    expect(res.body.warnings).not.toContain("Date is in the future");
  });

  it("9th scan in a minute from one IP → 429 SCAN_LIMIT, scanner not called", async () => {
    const { app, scanner } = await setup();
    for (let i = 0; i < 8; i++) expect((await upload(app, PNG)).status).toBe(200);
    const res = await upload(app, PNG);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("SCAN_LIMIT");
    expect(scanner).toHaveBeenCalledTimes(8);
  });

  it("rejected uploads count towards the limit too (limiter runs before parsing)", async () => {
    const { app } = await setup();
    // Rejected by the parser itself (wrong field), so these only count if the limiter runs first.
    const wrongField = () =>
      request(app).post("/api/scan").attach("photo", PNG, { filename: "a.png", contentType: "image/png" });
    for (let i = 0; i < 4; i++) expect((await wrongField()).status).toBe(400);
    // Rejected after parsing (magic bytes).
    for (let i = 0; i < 4; i++) expect((await upload(app, GIF, "r.gif", "image/gif")).status).toBe(415);
    expect((await upload(app, PNG)).status).toBe(429);
  });

  // Review task-04 S2: no body parser (JSON included) runs before the scan limiters.
  it("malformed and oversized JSON sent to /api/scan uses up the scan allowance", async () => {
    const { app, scanner } = await setup(undefined, { scanLimits: { perMinute: 2, perDay: 60 } });
    const malformed = await request(app).post("/api/scan").set("Content-Type", "application/json").send("{not json");
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("NO_FILE"); // never parsed as JSON on this route
    // The route never reads a non-multipart body, so for a 2 MB body the server answers before the
    // client has finished sending, and the client may see the 400 or a connection reset. Either way
    // the request has been counted.
    const oversized = await request(app)
      .post("/api/scan")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ x: "y".repeat(2 * 1024 * 1024) }))
      .then(
        (res) => ({ status: res.status, code: res.body?.error?.code as string | undefined }),
        (err: NodeJS.ErrnoException) => ({ status: 0, code: err.code }),
      );
    expect([
      { status: 400, code: "NO_FILE" },
      { status: 0, code: "ECONNRESET" },
      { status: 0, code: "EPIPE" },
    ]).toContainEqual(oversized);
    // Allowance used up: the next request is refused before any parsing, JSON or multipart.
    const blockedJson = await request(app).post("/api/scan").set("Content-Type", "application/json").send("{not json");
    expect(blockedJson.status).toBe(429);
    expect(blockedJson.body.error.code).toBe("SCAN_LIMIT");
    const blockedUpload = await upload(app, PNG);
    expect(blockedUpload.status).toBe(429);
    expect(scanner).not.toHaveBeenCalled();
    // Other routes are unaffected and still JSON-parse with the usual errors.
    expect((await request(app).get("/api/health")).status).toBe(200);
    const other = await request(app).post("/api/nope").set("Content-Type", "application/json").send("{not json");
    expect(other.status).toBe(400);
    expect(other.body.error.code).toBe("BAD_JSON");
  });

  it("the daily limit applies separately (configurable)", async () => {
    const { app } = await setup(undefined, { scanLimits: { perMinute: 100, perDay: 2 } });
    expect((await upload(app, PNG)).status).toBe(200);
    expect((await upload(app, PNG)).status).toBe(200);
    const res = await upload(app, PNG);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("SCAN_LIMIT");
    expect(res.body.error.message).toMatch(/today|tomorrow/i);
  });

  it("limits are per client IP behind one proxy hop (trust proxy = 1)", async () => {
    const { app } = await setup(undefined, { scanLimits: { perMinute: 1, perDay: 60 } });
    const from = (ip: string) =>
      request(app).post("/api/scan").set("X-Forwarded-For", ip).attach("image", PNG, { filename: "a.png", contentType: "image/png" });
    expect((await from("203.0.113.1")).status).toBe(200);
    expect((await from("203.0.113.1")).status).toBe(429);
    expect((await from("203.0.113.2")).status).toBe(200);
  });

  it("the health check is not rate-limited", async () => {
    const { app } = await setup(undefined, { scanLimits: { perMinute: 1, perDay: 1 } });
    await upload(app, PNG);
    await upload(app, PNG);
    expect((await request(app).get("/api/health")).status).toBe(200);
  });
});
