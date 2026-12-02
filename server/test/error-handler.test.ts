import { describe, it, expect, vi, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import { errorHandler, INTERNAL_ERROR_BODY } from "../src/errors.js";

// Review task-01-codex-2 S2: unknown errors — including ones whose `type` collides with an
// inherited Object property — must get the exact fixed INTERNAL 500, never crash the handler.
// Harness: a throwaway app with one route that throws the given error, then the real errorHandler.
function harness(err: unknown) {
  const app = express();
  app.get("/boom", () => {
    throw err;
  });
  app.use(errorHandler);
  return app;
}

function withType(type: string) {
  return Object.assign(new Error("FICTIONAL_DETAIL_93b1"), { type });
}

describe("errorHandler fallback", () => {
  afterEach(() => vi.restoreAllMocks());

  const cases: Array<[string, unknown]> = [
    ["plain Error", new Error("FICTIONAL_DETAIL_93b1")],
    ["unknown type string", withType("unknown.type")],
    ["type 'constructor' (inherited key)", withType("constructor")],
    ["type 'toString' (inherited key)", withType("toString")],
    ["type '__proto__' (inherited key)", withType("__proto__")],
    ["type 'hasOwnProperty' (inherited key)", withType("hasOwnProperty")],
    ["server-side stream.not.readable", withType("stream.not.readable")],
    ["thrown non-Error value", "FICTIONAL_DETAIL_93b1"],
  ];

  it.each(cases)("%s → exact fixed INTERNAL 500 JSON", async (_name, err) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(harness(err)).get("/boom");
    expect(res.status).toBe(500);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.body).toEqual(INTERNAL_ERROR_BODY);
    expect(res.text).not.toContain("FICTIONAL_DETAIL_93b1");
  });
});
