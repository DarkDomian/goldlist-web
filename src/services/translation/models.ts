export type TranslationBackend = "webgpu" | "wasm";

export type TranslationDtype = "q4f16" | "q4" | "q8" | "fp16" | "fp32";

export interface TranslationModelRequirements {
  webgpu?: boolean;
  shaderF16?: boolean;
  wasm?: boolean;
  wasmSimd?: boolean;
  minDeviceMemoryGb?: number;
}

export interface TranslationModel {
  id: string;
  label: string;
  modelId: string;
  backend: TranslationBackend;
  dtype: TranslationDtype;
  sizeBytes: number;
  quality: number;
  requirements: TranslationModelRequirements;
}

export interface TranslationLoadAttempt {
  modelId: string;
  backend: TranslationBackend;
  dtype: TranslationDtype;
}

export const TRANSLATION_CACHE_KEY = "transformers-cache";

export const TRANSLATION_MODELS: readonly TranslationModel[] = [
  {
    id: "translategemma-4b-q4f16-webgpu",
    label: "TranslateGemma 4B · WebGPU",
    modelId: "onnx-community/translategemma-text-4b-it-ONNX",
    backend: "webgpu",
    dtype: "q4f16",
    sizeBytes: 2_600_000_000,
    quality: 2,
    requirements: {
      webgpu: true,
      shaderF16: true,
      minDeviceMemoryGb: 8,
    },
  },
  {
    id: "translategemma-4b-q4-wasm",
    label: "TranslateGemma 4B · WebAssembly",
    modelId: "onnx-community/translategemma-text-4b-it-ONNX",
    backend: "wasm",
    dtype: "q4",
    sizeBytes: 2_300_000_000,
    quality: 1,
    requirements: {
      wasm: true,
      wasmSimd: true,
      minDeviceMemoryGb: 4,
    },
  },
];

export function getTranslationModel(id: string): TranslationModel | undefined {
  return TRANSLATION_MODELS.find((model) => model.id === id);
}

export function modelDownloadLabel(model: TranslationModel): string {
  const gigabytes = model.sizeBytes / 1_000_000_000;
  return `${gigabytes.toFixed(1)} GB`;
}

export function loadAttemptsFor(model: TranslationModel): TranslationLoadAttempt[] {
  if (model.backend === "webgpu") {
    return [
      { modelId: model.modelId, backend: "webgpu", dtype: "q4f16" },
      { modelId: model.modelId, backend: "wasm", dtype: "q4" },
    ];
  }
  return [{ modelId: model.modelId, backend: "wasm", dtype: model.dtype }];
}
