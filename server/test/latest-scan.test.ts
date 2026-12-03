// Only the newest scan may change the screen (review task-08 S1). Uses deferred promises, never Gemini.
import { describe, expect, it, vi } from "vitest";
import { createLatest, runLatest } from "../../client/src/lib/latest.ts";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe("runLatest", () => {
  it("applies the current request's result", async () => {
    const latest = createLatest();
    const d = deferred<string>();
    const ok = vi.fn();
    const fail = vi.fn();
    void runLatest(latest, () => d.promise, ok, fail);
    d.resolve("scan");
    await settle();
    expect(ok).toHaveBeenCalledWith("scan");
    expect(fail).not.toHaveBeenCalled();
  });

  it("a scan that finishes after the user navigated away changes nothing", async () => {
    const latest = createLatest();
    const d = deferred<string>();
    const ok = vi.fn();
    const fail = vi.fn();
    void runLatest(latest, () => d.promise, ok, fail);
    latest.invalidate(); // e.g. ReceiptLens clicked, manual entry opened
    d.resolve("old scan");
    await settle();
    expect(ok).not.toHaveBeenCalled();
  });

  it("a late failure after navigating away changes nothing either", async () => {
    const latest = createLatest();
    const d = deferred<string>();
    const fail = vi.fn();
    void runLatest(latest, () => d.promise, vi.fn(), fail);
    latest.invalidate();
    d.reject(new Error("late"));
    await settle();
    expect(fail).not.toHaveBeenCalled();
  });

  it("an older scan can't replace a newer one, whichever finishes first", async () => {
    const latest = createLatest();
    const a = deferred<string>();
    const b = deferred<string>();
    const ok = vi.fn();
    const fail = vi.fn();
    void runLatest(latest, () => a.promise, ok, fail);
    void runLatest(latest, () => b.promise, ok, fail);
    b.resolve("new");
    await settle();
    a.resolve("old");
    a.promise.catch(() => {});
    await settle();
    expect(ok.mock.calls).toEqual([["new"]]);
    expect(fail).not.toHaveBeenCalled();
  });
});
