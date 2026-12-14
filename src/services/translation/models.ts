export type TranslationBackend = "webgpu" | "wasm";

export type TranslationDtype = "q4f16" | "q4" | "q8" | "fp16" | "fp32";

export type TranslationPipelineTask = "text-generation" | "translation";

export interface TranslationPair {
  source: string;
  target: string;
}

export type TranslationCoverage =
  | { kind: "fixed-pair"; pairs: readonly TranslationPair[] }
  | { kind: "multilingual"; pairs: readonly TranslationPair[] }
  | { kind: "unknown" };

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
  pipelineTask: TranslationPipelineTask;
  coverage: TranslationCoverage;
  summary: string;
  guidance: string;
  requirements: TranslationModelRequirements;
}

export interface TranslationLoadAttempt {
  modelId: string;
  backend: TranslationBackend;
  dtype: TranslationDtype;
  task: TranslationPipelineTask;
}

export const TRANSLATION_CACHE_KEY = "transformers-cache";

const ENGLISH_TO_RUSSIAN: readonly TranslationPair[] = [
  { source: "en", target: "ru" },
];

export const TRANSLATION_MODELS: readonly TranslationModel[] = [
  {
    id: "translategemma-4b-q4f16-webgpu",
    label: "TranslateGemma 4B · WebGPU",
    modelId: "onnx-community/translategemma-text-4b-it-ONNX",
    backend: "webgpu",
    dtype: "q4f16",
    sizeBytes: 2_600_000_000,
    quality: 3,
    pipelineTask: "text-generation",
    coverage: { kind: "multilingual", pairs: ENGLISH_TO_RUSSIAN },
    summary: "Large multilingual chat model with the highest translation quality.",
    guidance:
      "Choose this for the best translations when your device supports WebGPU and has enough memory.",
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
    quality: 2,
    pipelineTask: "text-generation",
    coverage: { kind: "multilingual", pairs: ENGLISH_TO_RUSSIAN },
    summary: "Large multilingual chat model running on WebAssembly.",
    guidance:
      "Choose this when WebGPU is unavailable; it has a larger footprint and slower translation than the compact model.",
    requirements: {
      wasm: true,
      wasmSimd: true,
      minDeviceMemoryGb: 4,
    },
  },
  {
    id: "opus-mt-en-ru-q8-wasm",
    label: "Opus-MT English → Russian · WebAssembly",
    modelId: "Xenova/opus-mt-en-ru",
    backend: "wasm",
    dtype: "q8",
    sizeBytes: 120_000_000,
    quality: 1,
    pipelineTask: "translation",
    coverage: { kind: "fixed-pair", pairs: ENGLISH_TO_RUSSIAN },
    summary: "Compact fixed-pair translation model for English to Russian.",
    guidance:
      "Choose this for a small download and lower memory use when English to Russian is all you need.",
    requirements: {
      wasm: true,
      minDeviceMemoryGb: 2,
    },
  },
];

export function getTranslationModel(id: string): TranslationModel | undefined {
  return TRANSLATION_MODELS.find((model) => model.id === id);
}

export function modelDownloadLabel(model: TranslationModel): string {
  if (model.sizeBytes >= 1_000_000_000) {
    return `${(model.sizeBytes / 1_000_000_000).toFixed(1)} GB`;
  }
  return `${Math.round(model.sizeBytes / 1_000_000)} MB`;
}

export function modelBackendLabel(model: TranslationModel): string {
  return model.backend === "webgpu" ? "WebGPU" : "WebAssembly";
}

const LANGUAGE_LABELS: Readonly<Record<string, string>> = {
  en: "English",
  ru: "Russian",
};

function languageLabel(code: string): string {
  return LANGUAGE_LABELS[code.toLowerCase()] ?? code.toUpperCase();
}

export function modelCoverageLabel(model: TranslationModel): string {
  if (model.coverage.kind === "unknown") {
    return "Coverage not specified";
  }

  const pairs = model.coverage.pairs.map(
    (pair) => `${languageLabel(pair.source)} → ${languageLabel(pair.target)}`,
  );
  const label = pairs.length > 0 ? pairs.join(", ") : "no verified pairs";

  return model.coverage.kind === "fixed-pair"
    ? `${label} only`
    : `Multilingual · tested ${label}`;
}

export function loadAttemptsFor(model: TranslationModel): TranslationLoadAttempt[] {
  if (model.backend === "webgpu") {
    return [
      {
        modelId: model.modelId,
        backend: "webgpu",
        dtype: "q4f16",
        task: model.pipelineTask,
      },
      {
        modelId: model.modelId,
        backend: "wasm",
        dtype: "q4",
        task: model.pipelineTask,
      },
    ];
  }
  return [
    {
      modelId: model.modelId,
      backend: "wasm",
      dtype: model.dtype,
      task: model.pipelineTask,
    },
  ];
}
