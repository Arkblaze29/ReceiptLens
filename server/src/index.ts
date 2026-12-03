import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createApp } from "./app.js";
import { createLock } from "./lib/lock.js";
import { createStore } from "./lib/store.js";
import { startPhotoSweep, sweepAbandonedPhotos } from "./lib/sweep.js";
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
const repoRoot = findRepoRoot(here);
const uploadsDir = path.join(repoRoot, "uploads");
const dataDir = path.join(repoRoot, "data");
const store = createStore(dataDir, path.join(dataDir, "seed.json"));

// One image lock shared by the receipts routes and the photo clean-up (abandoned scans deleted after an hour).
const imageLock = createLock();
startPhotoSweep(() => sweepAbandonedPhotos({ store, uploadsDir, lock: imageLock }));

createApp({ model: PRIMARY_MODEL, scanReceipt, uploadsDir, store, receiptHooks: { lock: imageLock } }).listen(port, () => {
  console.log(`ReceiptLens API listening on http://localhost:${port}`);
});
