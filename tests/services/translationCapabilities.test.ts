import { describe, expect, it } from "vitest";
import type { TranslationCapabilities } from "@/services/translation/capabilities";
import {
  evaluateTranslationModels,
  selectTranslationModel,
} from "@/services/translation/capabilities";
import { TRANSLATION_MODELS } from "@/services/translation/models";

function capabilities(
  overrides: Partial<TranslationCapabilities> = {},
): TranslationCapabilities {
  return {
    webgpu: true,
    shaderF16: true,
    wasm: true,
    wasmSimd: true,
    wasmThreads: false,
    deviceMemoryGb: 8,
    storageAvailableBytes: 10_000_000_000,
    cacheStorage: true,
    ...overrides,
  };
}

describe("translation capabilities", () => {
  it("selects the WebGPU model on a capable device", () => {
    const selection = selectTranslationModel(capabilities());
    expect(selection.model?.id).toBe("translategemma-4b-q4f16-webgpu");
    expect(selection.fallbackReason).toBeUndefined();
  });

  it("selects the WASM model without WebGPU or FP16", () => {
    for (const overrides of [
      { webgpu: false, shaderF16: false },
      { shaderF16: false },
    ]) {
      const selection = selectTranslationModel(capabilities(overrides));
      expect(selection.model?.id).toBe("translategemma-4b-q4-wasm");
    }
  });

  it("marks every model incompatible when storage is too small", () => {
    const evaluated = evaluateTranslationModels(
      capabilities({ storageAvailableBytes: 100 }),
    );
    expect(evaluated.every((item) => !item.compatible)).toBe(true);
    expect(
      evaluated.every((item) => item.reason?.includes("storage")),
    ).toBe(true);
    expect(selectTranslationModel(capabilities({ storageAvailableBytes: 100 })).model).toBeNull();
  });

  it("does not block when optional capability APIs are unknown", () => {
    const selection = selectTranslationModel(
      capabilities({
        deviceMemoryGb: undefined,
        storageAvailableBytes: undefined,
        cacheStorage: false,
      }),
    );
    expect(selection.model?.id).toBe("translategemma-4b-q4f16-webgpu");
  });

  it("falls back from an incompatible saved model and explains why", () => {
    const selection = selectTranslationModel(
      capabilities({ shaderF16: false }),
      "translategemma-4b-q4f16-webgpu",
    );
    expect(selection.model?.id).toBe("translategemma-4b-q4-wasm");
    expect(selection.fallbackReason).toContain("FP16");
  });

  it("keeps a compatible saved model", () => {
    const selection = selectTranslationModel(
      capabilities(),
      "translategemma-4b-q4-wasm",
    );
    expect(selection.model?.id).toBe("translategemma-4b-q4-wasm");
    expect(selection.fallbackReason).toBeUndefined();
  });

  it("reports no local model when nothing is compatible", () => {
    const selection = selectTranslationModel(
      capabilities({ webgpu: false, wasm: false, wasmSimd: false }),
    );
    expect(selection.model).toBeNull();
    expect(selection.fallbackReason).toContain("No local translation model");
    expect(TRANSLATION_MODELS).toHaveLength(3);
  });

  it("offers the compact model on a WASM device without changing the default", () => {
    const wasmDevice = capabilities({ webgpu: false, shaderF16: false });
    const evaluated = evaluateTranslationModels(wasmDevice);
    const opus = evaluated.find(
      (item) => item.model.id === "opus-mt-en-ru-q8-wasm",
    );

    expect(opus?.compatible).toBe(true);
    expect(opus?.reason).toBeUndefined();
    expect(selectTranslationModel(wasmDevice).model?.id).toBe(
      "translategemma-4b-q4-wasm",
    );
  });

  it("keeps an explicitly saved compact model when it is compatible", () => {
    const selection = selectTranslationModel(
      capabilities({ webgpu: false, shaderF16: false }),
      "opus-mt-en-ru-q8-wasm",
    );

    expect(selection.model?.id).toBe("opus-mt-en-ru-q8-wasm");
    expect(selection.fallbackReason).toBeUndefined();
  });

  it("falls back from an incompatible compact model with a reason", () => {
    const selection = selectTranslationModel(
      capabilities({ wasm: false, wasmSimd: false }),
      "opus-mt-en-ru-q8-wasm",
    );

    expect(selection.model?.id).toBe("translategemma-4b-q4f16-webgpu");
    expect(selection.fallbackReason).toContain("WebAssembly");
  });

  it("enforces the compact model memory floor", () => {
    const opus = evaluateTranslationModels(
      capabilities({
        webgpu: false,
        shaderF16: false,
        deviceMemoryGb: 1,
      }),
    ).find((item) => item.model.id === "opus-mt-en-ru-q8-wasm");

    expect(opus?.compatible).toBe(false);
    expect(opus?.reason).toContain("1 GB");
    expect(opus?.reason).toContain("2 GB");
  });
});
