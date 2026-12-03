// Codex task-05 S4: the payment-method sanitizer runs synchronously on untrusted model text, so it must do
// linear work. Each case runs the real normaliseExtraction in a separate Node process with a hard deadline:
// a backtracking regex makes the child time out (and the test fail) instead of hanging the test run.
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER_DIR = fileURLToPath(new URL("..", import.meta.url));
const CHILD_DEADLINE_MS = 15_000; // startup included; a catastrophic case never finishes
const NORMALISE_BUDGET_MS = 250; // measured inside the child, around normaliseExtraction only

const CHILD = `
const { normaliseExtraction } = await import("./src/lib/gemini.ts");
let input = "";
for await (const chunk of process.stdin) input += chunk;
const results = JSON.parse(input).map((payment_method) => {
  const raw = { readable: true, merchant: "Shop", items: [{ name: "Bread", total: "1.00" }], total: "1.00", payment_method };
  const t0 = performance.now();
  const r = normaliseExtraction(raw, "2026-12-03");
  return { ms: performance.now() - t0, paymentMethod: r.extraction.paymentMethod };
});
process.stdout.write(JSON.stringify(results));
`;

function normaliseInChild(paymentMethods: string[]) {
  const res = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", CHILD], {
    cwd: SERVER_DIR,
    input: JSON.stringify(paymentMethods),
    encoding: "utf8",
    timeout: CHILD_DEADLINE_MS,
  });
  expect(res.signal, "child was killed at the deadline: the sanitizer is not linear").toBeNull();
  expect(res.status, res.stderr).toBe(0);
  return JSON.parse(res.stdout) as { ms: number; paymentMethod: string | null }[];
}

describe("payment-method sanitizer stays linear on long mask runs (Codex task-05 S4)", () => {
  const cases: [string, string, string | null][] = [
    ["48 X's, no digit (Codex's hanging case)", "VISA " + "X".repeat(48), "VISA"],
    ["5,000 X's, no digit", "VISA " + "X".repeat(5000), "VISA"],
    ["5,000 *'s, no digit", "VISA " + "*".repeat(5000), "VISA"],
    ["mixed mask characters, no digit", "VISA " + "•X#*".repeat(2000), "VISA"],
    ["masks and dashes, no digit", "VISA " + "XX-".repeat(3000), "VISA"],
    ["mask run then full-width digits", "VISA " + "X".repeat(3000) + "１２３４", "VISA"],
    ["spaced mask groups then Arabic-Indic digits", "AMEX " + "XXXX ".repeat(1000) + "٤٢٤٢", "AMEX"],
    ["only masks and digits", "*".repeat(4000) + "1234", null],
  ];

  it("normalises every case within the time budget, with the type-only result", () => {
    const results = normaliseInChild(cases.map(([, input]) => input));
    results.forEach((r, i) => {
      const [label, , expected] = cases[i]!;
      expect(r.paymentMethod, label).toBe(expected);
      expect(r.ms, `${label}: ${r.ms.toFixed(1)} ms`).toBeLessThan(NORMALISE_BUDGET_MS);
    });
  });
});
