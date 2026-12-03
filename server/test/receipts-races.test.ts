// Codex task-06 S1/S2: image ownership and image files must stay consistent when requests overlap.
// Deterministic: file removal is held open by a gate, and the test waits for an exact event (the second
// request queued behind the lock, or reaching the store) instead of sleeping.
import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import fs from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import express from "express";
import { createApp } from "../src/app.js";
import { errorHandler, INTERNAL_ERROR_BODY } from "../src/errors.js";
import { createStore } from "../src/lib/store.js";
import { createLock } from "../src/lib/lock.js";
import { SEED_PATH, baseDeps, input, tempDir } from "./helpers.js";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const IMAGE_ID = "0b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

/** An app whose image removals wait at a gate; `removing` resolves when the first removal starts. */
async function gatedApp() {
  const uploadsDir = await tempDir();
  await writeFile(path.join(uploadsDir, IMAGE_ID), PNG);
  const realStore = createStore(await tempDir(), SEED_PATH);
  const store = { ...realStore, create: vi.fn(realStore.create) };
  const lock = createLock();
  const removing = deferred();
  let gate = deferred();
  let gated = false;
  const remove = async (file: string) => {
    if (gated) {
      removing.resolve();
      await gate.promise;
    }
    await rm(file, { force: true });
  };
  const app = createApp(baseDeps({ uploadsDir, store, receiptHooks: { lock, files: { remove } } }));
  return {
    app, store, lock, uploadsDir, removing,
    holdRemovals: () => { gated = true; gate = deferred(); },
    release: () => gate.resolve(),
  };
}

/** Every saved receipt's image must exist on disk. */
async function assertNoDanglingImages(app: Parameters<typeof request>[0]) {
  const list = (await request(app).get("/api/receipts")).body as { id: string; imageId: string | null }[];
  for (const r of list.filter((x) => x.imageId)) {
    const img = await request(app).get(`/api/images/${r.imageId}`);
    expect(img.status, `receipt ${r.id} points to a deleted image`).toBe(200);
  }
}

describe("image lifecycle is serialised with saves (Codex task-06 S1)", () => {
  it("DELETE vs re-attaching the same image: the save waits, then finds no image (400)", async () => {
    const t = await gatedApp();
    const first = await request(t.app).post("/api/receipts").send(input({ imageId: IMAGE_ID }));
    expect(first.status).toBe(201);
    t.store.create.mockClear();

    t.holdRemovals();
    const del = request(t.app).delete(`/api/receipts/${first.body.id}`).then((r) => r);
    await t.removing.promise; // the receipt is gone from the store; its file removal is held open
    const save = request(t.app).post("/api/receipts").send(input({ imageId: IMAGE_ID })).then((r) => r);
    // Either the save queues behind the delete (fixed), or it reaches the store while the delete is held (bug).
    await vi.waitFor(() => expect(t.lock.waiting + t.store.create.mock.calls.length).toBeGreaterThan(0));
    t.release();

    expect((await del).status).toBe(204);
    const saved = await save;
    expect(saved.status).toBe(400);
    expect(saved.body.error.message).toMatch(/^imageId: /);
    await assertNoDanglingImages(t.app);
  });

  it("DELETE vs an update that attaches the same image: the update waits, then finds no image (400)", async () => {
    const t = await gatedApp();
    const first = await request(t.app).post("/api/receipts").send(input({ imageId: IMAGE_ID }));
    const other = await request(t.app).post("/api/receipts").send(input());
    const update = vi.spyOn(t.store, "update");
    t.holdRemovals();
    const del = request(t.app).delete(`/api/receipts/${first.body.id}`).then((r) => r);
    await t.removing.promise;
    const put = request(t.app).put(`/api/receipts/${other.body.id}`).send(input({ imageId: IMAGE_ID })).then((r) => r);
    await vi.waitFor(() => expect(t.lock.waiting + update.mock.calls.length).toBeGreaterThan(0));
    t.release();

    expect((await del).status).toBe(204);
    expect((await put).status).toBe(400);
    await assertNoDanglingImages(t.app);
  });

  it("reset vs saving a scanned image: the save waits, then finds no image (400)", async () => {
    const t = await gatedApp();
    t.holdRemovals();
    const reset = request(t.app).post("/api/demo/reset").then((r) => r);
    await t.removing.promise; // the seed is restored; uploaded files are being removed
    const save = request(t.app).post("/api/receipts").send(input({ imageId: IMAGE_ID })).then((r) => r);
    await vi.waitFor(() => expect(t.lock.waiting + t.store.create.mock.calls.length).toBeGreaterThan(0));
    t.release();

    expect((await reset).status).toBe(200);
    expect((await save).status).toBe(400);
    await assertNoDanglingImages(t.app);
    expect((await request(t.app).get("/api/receipts")).body).toHaveLength(4);
  });

  it("a failed cleanup releases the lock only after every started removal settles", async () => {
    const uploadsDir = await tempDir();
    const second = "1b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png";
    await writeFile(path.join(uploadsDir, IMAGE_ID), PNG);
    await writeFile(path.join(uploadsDir, second), PNG);
    const lock = createLock();
    const slow = deferred();
    const slowStarted = deferred();
    let slowDone = false;
    const remove = async (file: string) => {
      if (file.endsWith(IMAGE_ID)) throw new Error("EPERM");
      slowStarted.resolve();
      await slow.promise;
      slowDone = true;
    };
    const app = createApp(baseDeps({ uploadsDir, receiptHooks: { lock, files: { remove } } }));
    const reset = request(app).post("/api/demo/reset").then((r) => r);
    await slowStarted.promise; // the reset holds the lock; one removal has failed, the other is pending
    const next = lock.run(async () => slowDone); // queued behind the reset
    await vi.waitFor(() => expect(lock.waiting).toBe(1));
    slow.resolve();
    expect((await reset).status).toBe(500);
    expect(await next).toBe(true); // ran only after the slow removal finished
  });
});

describe("image disappears between the check and sendFile (Codex task-06 S2)", () => {
  it("answers the JSON 404, not a 500 with an image content type", async () => {
    const uploadsDir = await tempDir();
    const file = path.join(uploadsDir, IMAGE_ID);
    await writeFile(file, PNG);
    const exists = async (f: string) => {
      await rm(f, { force: true }); // deleted right after the check says it's there
      return true;
    };
    const app = createApp(baseDeps({ uploadsDir, receiptHooks: { files: { exists } } }));
    const res = await request(app).get(`/api/images/${IMAGE_ID}`);
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: "No image with that id." } });
  });

  // Codex task-06-codex-2 S2: send stages the image headers (type, length, cache validators) after its own
  // stat but before it opens the file. A failure at open must still answer plain JSON with none of them.
  async function failAtOpen(open: (real: typeof fs.createReadStream, file: string) => fs.ReadStream | Readable) {
    const uploadsDir = await tempDir();
    await writeFile(path.join(uploadsDir, IMAGE_ID), PNG);
    const app = createApp(baseDeps({ uploadsDir }));
    const real = fs.createReadStream;
    const spy = vi
      .spyOn(fs, "createReadStream")
      .mockImplementationOnce(((file: string, opts: never) => open((f) => real(f, opts), file)) as typeof fs.createReadStream);
    try {
      const res = await request(app).get(`/api/images/${IMAGE_ID}`);
      expect(spy).toHaveBeenCalledTimes(1); // the failure really happened at open, after send's stat
      for (const h of ["last-modified", "accept-ranges", "cache-control", "content-range", "x-content-type-options"]) {
        expect(res.headers[h], h).toBeUndefined();
      }
      expect(res.headers["content-type"]).toMatch(/^application\/json/);
      return res;
    } finally {
      spy.mockRestore();
    }
  }

  it("the file vanishes after send's stat, before it is opened → JSON 404 with no image headers", async () => {
    const res = await failAtOpen((real, file) => {
      fs.rmSync(file);
      return real(file);
    });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: "No image with that id." } });
  });

  it("any other open failure → the fixed JSON 500, no detail, no image headers", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await failAtOpen(
      () =>
        new Readable({
          read() {
            this.destroy(Object.assign(new Error("FICTIONAL_DETAIL_77"), { code: "EACCES" }));
          },
        }),
    );
    log.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual(INTERNAL_ERROR_BODY);
    expect(JSON.stringify(res.body)).not.toContain("FICTIONAL_DETAIL_77");
  });

  it("a failure after the first bytes went out just closes the response (headers left alone)", async () => {
    const uploadsDir = await tempDir();
    await writeFile(path.join(uploadsDir, IMAGE_ID), PNG);
    const app = createApp(baseDeps({ uploadsDir }));
    let pushed = false;
    const spy = vi.spyOn(fs, "createReadStream").mockImplementationOnce((() =>
      new Readable({
        read() {
          if (!pushed) {
            pushed = true;
            this.push(PNG.subarray(0, 8)); // the headers and the first bytes go out
          } else {
            this.destroy(Object.assign(new Error("FICTIONAL_DETAIL_78"), { code: "EIO" }));
          }
        },
      })) as unknown as typeof fs.createReadStream);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const outcome = await request(app)
        .get(`/api/images/${IMAGE_ID}`)
        .buffer(true)
        .then(
          (r) => ({ status: r.status, bytes: Buffer.isBuffer(r.body) ? r.body.length : -1 }),
          () => ({ status: 0, bytes: 0 }), // the connection was closed mid-body
        );
      expect(spy).toHaveBeenCalledTimes(1);
      expect([0, 200]).toContain(outcome.status); // never a JSON error after a 200 began
      expect(outcome.bytes).toBeLessThan(PNG.length);
    } finally {
      spy.mockRestore();
      log.mockRestore();
    }
  });

  it("a send error after headers went out is passed on, never answered with a second JSON body", () => {
    const err = new Error("stream broke");
    const res = { headersSent: true, status: vi.fn(), json: vi.fn() };
    const next = vi.fn();
    errorHandler(err, {} as express.Request, res as unknown as express.Response, next);
    expect(next).toHaveBeenCalledWith(err);
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});
