import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { baseDeps } from "./helpers.js";

// Review task-01 S1: JSON-parser rejections are client errors with fixed messages, never 500s,
// and the response never echoes request content or a stack trace.
const MARKER = "SYNTHETIC_MARKER_7f3a";

function expectSafeError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers["content-type"]).toMatch(/^application\/json/);
  expect(Object.keys(res.body)).toEqual(["error"]);
  expect(res.body.error.code).toBe(code);
  expect(typeof res.body.error.message).toBe("string");
  expect(res.text).not.toContain(MARKER);
  expect(res.text).not.toMatch(/\bat .+\.(js|ts):\d+/); // no stack frames
}

describe("JSON body parser errors", () => {
  const app = createApp(baseDeps());

  it("oversize JSON body → 413 PAYLOAD_TOO_LARGE", async () => {
    const big = JSON.stringify({ note: MARKER + "x".repeat(1_048_576) });
    const res = await request(app).post("/api/nope").set("Content-Type", "application/json").send(big);
    expectSafeError(res, 413, "PAYLOAD_TOO_LARGE");
  });

  it("unsupported charset → 415 UNSUPPORTED_ENCODING", async () => {
    const res = await request(app)
      .post("/api/nope")
      .set("Content-Type", "application/json; charset=iso-8859-1")
      .send(`{"note":"${MARKER}"}`);
    expectSafeError(res, 415, "UNSUPPORTED_ENCODING");
  });

  it("unsupported content-encoding → 415 UNSUPPORTED_ENCODING", async () => {
    const res = await request(app)
      .post("/api/nope")
      .set("Content-Type", "application/json")
      .set("Content-Encoding", "x-made-up")
      .send(`{"note":"${MARKER}"}`);
    expectSafeError(res, 415, "UNSUPPORTED_ENCODING");
  });

  it("malformed JSON → 400 BAD_JSON (unchanged)", async () => {
    const res = await request(app)
      .post("/api/nope")
      .set("Content-Type", "application/json")
      .send(`{"note": "${MARKER}"`);
    expectSafeError(res, 400, "BAD_JSON");
  });
});
