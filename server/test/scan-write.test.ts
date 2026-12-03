// Review task-04 S1: a failed image write must not leave a partial file behind, and must never
// remove a file that belongs to an earlier successful write. Filesystem faults are injected by
// wrapping node:fs/promises; everything else uses the real filesystem in a temp directory.
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createApp } from "../src/app.js";
import { writeNewFile } from "../src/lib/upload.js";
import { baseDeps, tempDir } from "./helpers.js";

type Mode = null | "partialWrite" | "closeFails" | "partialWriteAndRmFails";
const fault = vi.hoisted(() => ({ mode: null as Mode, closes: 0 }));
const fsError = (code: string) => Object.assign(new Error(`synthetic ${code}`), { code });

vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...real,
    open: async (...args: Parameters<typeof real.open>) => {
      const handle = await real.open(...args);
      if (fault.mode === "partialWrite" || fault.mode === "partialWriteAndRmFails") {
        return {
          writeFile: async (data: Buffer) => {
            await handle.write(data.subarray(0, 8)); // 8 bytes land on disk, then the disk "fills up"
            throw fsError("ENOSPC");
          },
          close: () => {
            fault.closes++;
            return handle.close();
          },
        };
      }
      if (fault.mode === "closeFails") {
        return {
          writeFile: (data: Buffer) => handle.writeFile(data),
          close: async () => {
            await handle.close(); // release the real handle so Windows can delete the file
            throw fsError("EIO");
          },
        };
      }
      return handle;
    },
    rm: async (...args: Parameters<typeof real.rm>) => {
      if (fault.mode === "partialWriteAndRmFails") throw fsError("EPERM");
      return real.rm(...args);
    },
  };
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const DATA = Buffer.alloc(100, 9);
const goodRaw = { readable: true, merchant: "Greenleaf Mart", date: "2026-11-28", currency: "SGD", items: [{ name: "A", total: "4.50" }], total: "4.50" };

beforeEach(() => {
  fault.mode = null;
  fault.closes = 0;
  vi.restoreAllMocks();
});

describe("writeNewFile", () => {
  it("writes the whole file when nothing fails", async () => {
    const file = path.join(await tempDir(), "a.png");
    await writeNewFile(file, DATA);
    expect(await readFile(file)).toEqual(DATA);
  });

  it("partial write fails → rejects with the original error and removes the partial file", async () => {
    fault.mode = "partialWrite";
    const dir = await tempDir();
    await expect(writeNewFile(path.join(dir, "a.png"), DATA)).rejects.toMatchObject({ code: "ENOSPC" });
    expect(await readdir(dir)).toEqual([]);
    expect(fault.closes).toBe(1); // the handle is closed, not leaked
  });

  it("close fails after a full write → rejects and removes the file (contents not guaranteed)", async () => {
    fault.mode = "closeFails";
    const dir = await tempDir();
    await expect(writeNewFile(path.join(dir, "a.png"), DATA)).rejects.toMatchObject({ code: "EIO" });
    expect(await readdir(dir)).toEqual([]);
  });

  it("existing file (collision) → rejects with EEXIST and leaves the existing file untouched", async () => {
    const dir = await tempDir();
    const file = path.join(dir, "a.png");
    await writeFile(file, "earlier successful write");
    await expect(writeNewFile(file, DATA)).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readFile(file, "utf8")).toBe("earlier successful write");
  });

  it("missing directory → rejects with ENOENT, nothing created", async () => {
    const dir = await tempDir();
    await expect(writeNewFile(path.join(dir, "nope", "a.png"), DATA)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readdir(dir)).toEqual([]);
  });

  it("cleanup itself fails → still rejects with the original error and logs one fixed line", async () => {
    fault.mode = "partialWriteAndRmFails";
    const logged: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...args) => void logged.push(...args));
    const dir = await tempDir();
    await expect(writeNewFile(path.join(dir, "a.png"), DATA)).rejects.toMatchObject({ code: "ENOSPC" });
    expect(logged).toHaveLength(1);
    expect(String(logged[0])).toMatch(/^Could not remove a partly written image: a\.png$/);
    // Honest limitation: if the filesystem refuses removal, the partial file stays.
    expect(await readdir(dir)).toEqual(["a.png"]);
  });
});

describe("POST /api/scan image persistence failures", () => {
  async function setup(uploadsDir?: string) {
    const dir = uploadsDir ?? (await tempDir());
    const app = createApp(baseDeps({ scanReceipt: async () => goodRaw, uploadsDir: dir }));
    return { app, dir };
  }
  const upload = (app: Parameters<typeof request>[0]) =>
    request(app).post("/api/scan").attach("image", PNG, { filename: "r.png", contentType: "image/png" });

  it("partial write → fixed 500 INTERNAL and no file left in uploads", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fault.mode = "partialWrite";
    const { app, dir } = await setup();
    const res = await upload(app);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: "INTERNAL", message: "Something went wrong on the server." } });
    expect(res.text).not.toMatch(/ENOSPC|synthetic/);
    expect(await readdir(dir)).toEqual([]);
    expect(fault.closes).toBe(1);
  });

  it("uploads path is not a directory → fixed 500 INTERNAL, nothing written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const parent = await tempDir();
    const notADir = path.join(parent, "uploads");
    await writeFile(notADir, "a file, not a folder");
    const { app } = await setup(notADir);
    const res = await upload(app);
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL");
    expect(await readdir(parent)).toEqual(["uploads"]);
    expect(await readFile(notADir, "utf8")).toBe("a file, not a folder");
  });

  it("no fault → the image is written in full", async () => {
    const { app, dir } = await setup();
    const res = await upload(app);
    expect(res.status).toBe(200);
    expect(await readFile(path.join(dir, res.body.imageId))).toEqual(PNG);
  });
});
