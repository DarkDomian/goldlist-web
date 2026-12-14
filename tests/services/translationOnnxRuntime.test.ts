import { describe, expect, it } from "vitest";
import { onnxRuntimeWasmPaths } from "@/services/translation/onnxRuntime";

describe("onnx runtime configuration", () => {
  it("points at the jsep binary that has the CPU GatherBlockQuantized kernel", () => {
    const paths = onnxRuntimeWasmPaths("1.31.0-test");

    expect(paths.mjs).toBe(
      "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-test/dist/ort-wasm-simd-threaded.jsep.mjs",
    );
    expect(paths.wasm).toBe(
      "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-test/dist/ort-wasm-simd-threaded.jsep.wasm",
    );
    expect(paths.wasm).not.toContain("asyncify");
  });
});
