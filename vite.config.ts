import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const pkg = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };

const rawBase = process.env.BASE_PATH ?? "/";
const base = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
const buildId =
  process.env.BUILD_ID ??
  process.env.GITHUB_SHA?.slice(0, 12) ??
  new Date().toISOString().replace(/[-:.TZ]/g, "");

export default defineConfig({
  base,
  plugins: [
    react(),
    {
      name: "goldlist-version-manifest",
      apply: "build",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: JSON.stringify({ version: pkg.version, buildId }),
        });
      },
    },
    VitePWA({
      registerType: "prompt",
      injectRegister: null,
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "GoldList",
        short_name: "GoldList",
        description: "A local-first GoldList vocabulary notebook.",
        theme_color: "#f6f2ea",
        background_color: "#f6f2ea",
        display: "standalone",
        start_url: base,
        scope: base,
        icons: [
          {
            src: "favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        globIgnores: ["**/version.json"],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(buildId),
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Transformers.js imports `onnxruntime-web/webgpu`, whose JS ships the
      // asyncify WASM binary. That binary is missing the CPU kernel for
      // com.microsoft.GatherBlockQuantized, so 4-bit models (model_q4) fail on
      // the WASM execution provider with:
      //   Could not find an implementation for GatherBlockQuantized(1)
      // The `all` bundle uses the jsep binary, which contains both the WebGPU
      // and CPU kernels. See https://github.com/microsoft/onnxruntime/issues/33961
      "onnxruntime-web/webgpu": "onnxruntime-web/all",
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
});
