import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { baseDeps } from "./helpers.js";

describe("health", () => {
  const app = createApp(baseDeps({ model: "gemini-3.5-flash-lite" }));

  it("GET /api/health returns ok and the model", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, model: "gemini-3.5-flash-lite" });
  });

  it("unknown /api route returns the error shape with NOT_FOUND", async () => {
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.body.error.message).toBe("No API route for GET /api/nope");
  });
});
