import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const budget = 500 * 1024;

const html = readFileSync(resolve(dist, "index.html"), "utf8");
const initialJs = Array.from(
  new Set(
    Array.from(html.matchAll(/(?:src|href)="([^"]+\.js)"/g)).map((match) => match[1]),
  ),
);

if (initialJs.length === 0) {
  console.error("No initial JavaScript found in dist/index.html");
  process.exit(1);
}

let total = 0;
for (const asset of initialJs) {
  const relative = asset.includes("/assets/")
    ? asset.slice(asset.indexOf("/assets/") + 1)
    : asset.replace(/^\.?\//, "");
  const path = resolve(dist, relative);
  statSync(path);
  const bytes = gzipSync(readFileSync(path)).length;
  total += bytes;
  console.log(`${asset}: ${(bytes / 1024).toFixed(2)} kB gzipped`);
}

const sw = resolve(dist, "sw.js");
statSync(sw);
console.log(`service worker: ${(statSync(sw).size / 1024).toFixed(2)} kB`);

// The translation worker must ship the ONNX Runtime build that has the CPU
// GatherBlockQuantized kernel (the `jsep` binary). The `webgpu` entry that
// Transformers.js imports by default points at the asyncify binary, which
// lacks it, so any 4-bit model fails on the WASM execution provider.
// See https://github.com/microsoft/onnxruntime/issues/33961
const worker = readdirSync(resolve(dist, "assets")).find((name) =>
  /^worker-.*\.js$/.test(name),
);
if (!worker) {
  console.error("No translation worker bundle found in dist/assets");
  process.exit(1);
}
const workerSource = readFileSync(resolve(dist, "assets", worker), "utf8");
if (!workerSource.includes("ort-wasm-simd-threaded.jsep.wasm")) {
  console.error(
    "The translation worker does not reference the jsep ONNX Runtime binary; " +
      "4-bit models would fail with 'Could not find an implementation for GatherBlockQuantized'.",
  );
  process.exit(1);
}
const wasm = readdirSync(resolve(dist, "assets")).find((name) =>
  /^ort-wasm-simd-threaded\.jsep-.*\.wasm$/.test(name),
);
if (!wasm) {
  console.error("The jsep ONNX Runtime binary was not emitted into dist/assets");
  process.exit(1);
}
console.log(`translation worker: ${worker} (${wasm})`);

console.log(
  `initial JavaScript: ${(total / 1024).toFixed(2)} kB gzipped (budget 500 kB)`,
);
if (total >= budget) {
  console.error("Initial JavaScript exceeds the 500 kB gzipped budget.");
  process.exit(1);
}
