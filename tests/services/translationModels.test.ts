import { describe, expect, it } from "vitest";
import {
  getTranslationModel,
  loadAttemptsFor,
  modelCoverageLabel,
  TRANSLATION_MODELS,
  type TranslationModel,
} from "@/services/translation/models";

const translategemma =
  getTranslationModel("translategemma-4b-q4f16-webgpu")!;
const opus = getTranslationModel("opus-mt-en-ru-q8-wasm")!;

describe("translation model catalog", () => {
  it("has unique ids and a compatible fallback plan", () => {
    const ids = TRANSLATION_MODELS.map((model) => model.id);
    expect(new Set(ids).size).toBe(ids.length);

    expect(loadAttemptsFor(translategemma)).toEqual([
      {
        modelId: "onnx-community/translategemma-text-4b-it-ONNX",
        backend: "webgpu",
        dtype: "q4f16",
        task: "text-generation",
      },
      {
        modelId: "onnx-community/translategemma-text-4b-it-ONNX",
        backend: "wasm",
        dtype: "q4",
        task: "text-generation",
      },
    ]);
  });

  it("adds a compact fixed-pair translation model", () => {
    expect(opus).toMatchObject({
      modelId: "Xenova/opus-mt-en-ru",
      backend: "wasm",
      dtype: "q8",
      pipelineTask: "translation",
      sizeBytes: 120_000_000,
      quality: 1,
    });
    expect(opus.sizeBytes).toBeLessThan(200_000_000);
    expect(opus.requirements).toMatchObject({
      wasm: true,
      minDeviceMemoryGb: 2,
    });
    expect(loadAttemptsFor(opus)).toEqual([
      {
        modelId: "Xenova/opus-mt-en-ru",
        backend: "wasm",
        dtype: "q8",
        task: "translation",
      },
    ]);
  });

  it("keeps TranslateGemma ranked above the compact model", () => {
    expect(translategemma.quality).toBeGreaterThan(
      getTranslationModel("translategemma-4b-q4-wasm")!.quality,
    );
    expect(getTranslationModel("translategemma-4b-q4-wasm")!.quality).toBeGreaterThan(
      opus.quality,
    );
  });
});

describe("model coverage labels", () => {
  it("labels fixed-pair coverage as its tested pair only", () => {
    expect(modelCoverageLabel(opus)).toBe("English → Russian only");
  });

  it("names tested pairs for multilingual models without overclaiming", () => {
    const label = modelCoverageLabel(translategemma);
    expect(label).toBe("Multilingual · tested English → Russian");
    expect(label).not.toMatch(/all languages/i);
  });

  it("reports unknown coverage instead of guessing", () => {
    const unknown: TranslationModel = {
      ...opus,
      coverage: { kind: "unknown" },
    };
    expect(modelCoverageLabel(unknown)).toBe("Coverage not specified");
  });
});
