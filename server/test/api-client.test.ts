// The client's API helper (client/src/lib/api.ts) with fetch stubbed: every failure must become an ApiFailure
// with string code/message (review task-08 S3). No network, no live server.
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiFailure } from "../../client/src/lib/api.ts";

const reply = (status: number, body: string | null, type = "application/json") =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status, headers: { "Content-Type": type } })));

const failure = async (p: Promise<unknown>): Promise<ApiFailure> => {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(ApiFailure);
  return e as ApiFailure;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api request errors", () => {
  it("passes a well-formed error envelope through", async () => {
    reply(409, JSON.stringify({ error: { code: "IMAGE_IN_USE", message: "in use" } }));
    const e = await failure(api.health());
    expect([e.code, e.message]).toEqual(["IMAGE_IN_USE", "in use"]);
  });

  it("an unconvertible message object gives the fixed fallback, not a raw TypeError", async () => {
    reply(500, JSON.stringify({ error: { code: 5, message: { toString: null, valueOf: null } } }));
    const e = await failure(api.health());
    expect([e.code, e.message]).toEqual(["HTTP_500", "The server answered 500."]);
  });

  it.each([
    ["number code", { code: 5, message: "x" }],
    ["object message", { code: "X", message: { a: 1 } }],
    ["missing message", { code: "X" }],
    ["null error", null],
    ["string error", "boom"],
  ])("%s → HTTP_<status> fallback", async (_, error) => {
    reply(500, JSON.stringify({ error }));
    const e = await failure(api.health());
    expect([e.code, e.message]).toEqual(["HTTP_500", "The server answered 500."]);
  });

  it("a non-JSON error body → HTTP_<status>", async () => {
    reply(502, "<html>Bad gateway</html>", "text/html");
    expect((await failure(api.health())).code).toBe("HTTP_502");
  });

  it("a non-JSON 2xx → BAD_RESPONSE", async () => {
    reply(200, "<html>proxy</html>", "text/html");
    expect((await failure(api.health())).code).toBe("BAD_RESPONSE");
  });

  it("a network rejection → NETWORK", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect((await failure(api.health())).code).toBe("NETWORK");
  });

  it("204 resolves with no body", async () => {
    reply(204, null);
    await expect(api.deleteReceipt("x")).resolves.toBeUndefined();
  });
});
