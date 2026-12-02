// Plain-Node smoke check of the compiled output (review task-02 B1).
// Vitest and Vite transform TypeScript sources, so they can't catch a module-format mismatch in dist/.
// This imports the emitted shared modules with stock Node and executes them, including totals → money.
import assert from "node:assert/strict";

const dist = new URL("../dist/shared/", import.meta.url);
const money = await import(new URL("money.js", dist).href);
const categories = await import(new URL("categories.js", dist).href);
const totals = await import(new URL("totals.js", dist).href);

assert.equal(money.toCents("S$1,234.50"), 123450);
assert.equal(money.formatCents(123450), "$1,234.50");
assert.equal(categories.suggestCategory("NTUC FairPrice", []), "Groceries");
const line = (totalCents) => ({ name: null, quantity: null, unitPriceCents: null, totalCents });
const check = totals.checkTotals([line(10000), line(1000)], null, 990, 11990);
assert.equal(check.status, "match");
assert.match(check.note, /\$119\.90/); // formatCents reached through totals' own import of money

console.log("smoke-dist: OK (stock Node imported and ran dist/shared money, categories, totals)");
