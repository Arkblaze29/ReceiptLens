import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createApp } from "./app.js";
import { PRIMARY_MODEL } from "./lib/gemini.js";

// Load server/.env if present (Node 24 built-in; no dotenv). Never log its contents.
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = [path.join(serverRoot, ".env"), path.join(serverRoot, "..", "..", ".env")].find(existsSync);
if (envFile) process.loadEnvFile(envFile);

const port = Number(process.env.PORT ?? 3001);

createApp({ model: PRIMARY_MODEL }).listen(port, () => {
  console.log(`ReceiptLens API listening on http://localhost:${port}`);
});
