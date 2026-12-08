import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const srcDir = path.join(rootDir, "node_modules", "stockfish", "bin");
const outDir = path.join(rootDir, "public", "engine");

const ENGINE_FILES = [
  "stockfish-19.js",
  "stockfish-19.wasm",
  "stockfish-19-lite.js",
  "stockfish-19-lite.wasm",
  "stockfish-19-lite-single.js",
  "stockfish-19-lite-single.wasm",
];

if (!fs.existsSync(srcDir)) {
  console.error(`[copy-engines] Source directory not found: ${srcDir}`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

let copied = 0;
for (const file of ENGINE_FILES) {
  const src = path.join(srcDir, file);
  const dest = path.join(outDir, file);
  if (!fs.existsSync(src)) {
    console.warn(`[copy-engines] Missing optional engine file: ${file}`);
    continue;
  }
  const srcSize = fs.statSync(src).size;
  if (fs.existsSync(dest) && fs.statSync(dest).size === srcSize) {
    continue;
  }
  fs.copyFileSync(src, dest);
  copied++;
}

console.log(
  copied > 0
    ? `[copy-engines] Copied ${copied} Stockfish 19 asset(s) to public/engine.`
    : "[copy-engines] Stockfish 19 assets already up to date.",
);
