import {
  loadAttemptsFor,
  TRANSLATION_MODELS,
  type TranslationLoadAttempt,
  type TranslationModel,
} from "./models";

export interface TranslationCapabilities {
  webgpu: boolean;
  shaderF16: boolean;
  wasm: boolean;
  wasmSimd: boolean;
  wasmThreads: boolean;
  gpuMaxBufferSize?: number;
  gpuMaxStorageBufferBindingSize?: number;
  deviceMemoryGb?: number;
  storageAvailableBytes?: number;
  storageUsageBytes?: number;
  cacheStorage: boolean;
}

export interface ModelCompatibility {
  model: TranslationModel;
  compatible: boolean;
  reason?: string;
  attempts: TranslationLoadAttempt[];
}

export interface TranslationSelection {
  model: TranslationModel | null;
  compatibility: ModelCompatibility | null;
  fallbackReason?: string;
}

export function evaluateModel(
  model: TranslationModel,
  capabilities: TranslationCapabilities,
): ModelCompatibility {
  const attempts = loadAttemptsFor(model);
  const reason = incompatibilityReason(model, capabilities);
  return {
    model,
    compatible: reason === undefined,
    reason,
    attempts: reason === undefined ? attempts : [],
  };
}

function incompatibilityReason(
  model: TranslationModel,
  capabilities: TranslationCapabilities,
): string | undefined {
  const requirements = model.requirements;

  if (requirements.webgpu && !capabilities.webgpu) {
    return "WebGPU is not available on this device.";
  }
  if (requirements.shaderF16 && !capabilities.shaderF16) {
    return "This device does not support FP16 shaders.";
  }
  if (requirements.wasm && !capabilities.wasm) {
    return "WebAssembly is not available on this device.";
  }
  if (requirements.wasmSimd && !capabilities.wasmSimd) {
    return "This browser does not support WebAssembly SIMD.";
  }
  if (
    requirements.minDeviceMemoryGb !== undefined &&
    capabilities.deviceMemoryGb !== undefined &&
    capabilities.deviceMemoryGb < requirements.minDeviceMemoryGb
  ) {
    return `This device reports ${capabilities.deviceMemoryGb} GB of memory; ${requirements.minDeviceMemoryGb} GB is recommended.`;
  }
  if (
    capabilities.storageAvailableBytes !== undefined &&
    capabilities.storageAvailableBytes < model.sizeBytes
  ) {
    return "There is not enough free storage for this model.";
  }
  return undefined;
}

export function evaluateTranslationModels(
  capabilities: TranslationCapabilities,
  models: readonly TranslationModel[] = TRANSLATION_MODELS,
): ModelCompatibility[] {
  return models.map((model) => evaluateModel(model, capabilities));
}

export function selectTranslationModel(
  capabilities: TranslationCapabilities,
  savedModelId?: string,
  models: readonly TranslationModel[] = TRANSLATION_MODELS,
): TranslationSelection {
  const compatibility = evaluateTranslationModels(capabilities, models);
  const saved = savedModelId
    ? compatibility.find((item) => item.model.id === savedModelId)
    : undefined;

  if (saved?.compatible) {
    return { model: saved.model, compatibility: saved };
  }

  const best =
    compatibility
      .filter((item) => item.compatible)
      .sort((a, b) => b.model.quality - a.model.quality)[0] ?? null;

  if (!best) {
    return {
      model: null,
      compatibility: null,
      fallbackReason:
        saved?.reason ??
        "No local translation model is compatible with this device.",
    };
  }

  return {
    model: best.model,
    compatibility: best,
    fallbackReason: saved?.reason,
  };
}

export function isModelCompatible(
  modelId: string,
  capabilities: TranslationCapabilities,
  models: readonly TranslationModel[] = TRANSLATION_MODELS,
): boolean {
  const model = models.find((item) => item.id === modelId);
  return model ? evaluateModel(model, capabilities).compatible : false;
}
