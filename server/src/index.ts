import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createApp } from "./app.js";
import { PRIMARY_MODEL, ScanError, createGeminiScanner, createGenaiTransport, type ScanFn } from "./lib/gemini.js";

// Load server/.env if present (Node 24 built-in; no dotenv). Never log its contents.
const here = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(here, "..");
const envFile = [path.join(serverRoot, ".env"), path.join(serverRoot, "..", "..", ".env")].find(existsSync);
if (envFile) process.loadEnvFile(envFile);

/**
 * The repo root: the nearest ancestor holding both client/ and shared/package.json. Works from
 * server/src (tsx) and server/dist/server/src (built), whatever the working directory is.
 */
function findRepoRoot(start: string): string {
  for (let dir = start; ; dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, "client")) && existsSync(path.join(dir, "shared", "package.json"))) return dir;
    if (path.dirname(dir) === dir) throw new Error("Could not find the ReceiptLens repo root");
  }
}

const apiKey = process.env.GEMINI_API_KEY?.trim();
const scanReceipt: ScanFn = apiKey
  ? createGeminiScanner(createGenaiTransport(apiKey))
  : async () => {
      throw new ScanError("AI_UNAVAILABLE");
    };
if (!apiKey) console.warn("GEMINI_API_KEY is not set: /api/scan will answer 503 AI_UNAVAILABLE.");

const port = Number(process.env.PORT ?? 3001);
const uploadsDir = path.join(findRepoRoot(here), "uploads");

createApp({ model: PRIMARY_MODEL, scanReceipt, uploadsDir }).listen(port, () => {
  console.log(`ReceiptLens API listening on http://localhost:${port}`);
});
