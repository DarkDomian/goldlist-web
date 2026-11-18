import { describe, expect, it } from "vitest";
import {
  getTranslationModel,
  loadAttemptsFor,
  TRANSLATION_MODELS,
} from "@/services/translation/models";

describe("translation model catalog", () => {
  it("has unique ids and a compatible fallback plan", () => {
    const ids = TRANSLATION_MODELS.map((model) => model.id);
    expect(new Set(ids).size).toBe(ids.length);

    const webgpu = getTranslationModel("translategemma-4b-q4f16-webgpu");
    expect(webgpu).toBeDefined();
    expect(loadAttemptsFor(webgpu!)).toEqual([
      {
        modelId: "onnx-community/translategemma-text-4b-it-ONNX",
        backend: "webgpu",
        dtype: "q4f16",
      },
      {
        modelId: "onnx-community/translategemma-text-4b-it-ONNX",
        backend: "wasm",
        dtype: "q4",
      },
    ]);
  });
});
