import { env } from "@huggingface/transformers";

const ONNX_RUNTIME_CDN = "https://cdn.jsdelivr.net/npm/onnxruntime-web";

export function onnxRuntimeWasmPaths(version: string): {
  mjs: string;
  wasm: string;
} {
  const base = `${ONNX_RUNTIME_CDN}@${version}/dist/ort-wasm-simd-threaded.jsep`;
  return { mjs: `${base}.mjs`, wasm: `${base}.wasm` };
}

/**
 * Transformers.js points ONNX Runtime at its asyncify WASM binary, which has
 * no CPU kernel for `com.microsoft.GatherBlockQuantized`. The 4-bit
 * TranslateGemma export (`model_q4.onnx`, used by the WebAssembly attempt)
 * therefore fails to load with:
 *
 *   Could not find an implementation for GatherBlockQuantized(1)
 *
 * The jsep binary contains both the WebGPU and CPU kernels. Point ONNX Runtime
 * at the jsep copy that matches the bundled runtime version, so 4-bit models
 * load on the WASM execution provider as well as WebGPU.
 *
 * See https://github.com/microsoft/onnxruntime/issues/33961
 */
export function configureOnnxRuntime(): void {
  const runtime = env.backends.onnx;
  const wasm = runtime?.wasm;
  const version = runtime?.versions?.web;
  if (!wasm || !version) {
    return;
  }
  wasm.wasmPaths = onnxRuntimeWasmPaths(version);
}
