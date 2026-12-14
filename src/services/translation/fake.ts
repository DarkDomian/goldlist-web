import type { TranslationEngine } from "@/domain/types";
import type { TranslationCapabilities } from "./capabilities";
import type { ModelCacheDeleteResult, ModelCacheStatus } from "./modelCache";
import {
  getTranslationModel,
  loadAttemptsFor,
  TRANSLATION_MODELS,
  type TranslationLoadAttempt,
  type TranslationModel,
} from "./models";
import type {
  TranslationConfigureOptions,
  TranslationPreparationInfo,
  TranslationProgress,
  TranslationService,
  TranslationStatus,
} from "./types";

const fakeCapabilities: TranslationCapabilities = {
  webgpu: true,
  shaderF16: true,
  wasm: true,
  wasmSimd: true,
  wasmThreads: true,
  deviceMemoryGb: 8,
  cacheStorage: true,
};

function fakeModel(modelId?: string): TranslationModel {
  return getTranslationModel(modelId ?? "") ?? TRANSLATION_MODELS[0]!;
}

const e2ePreparedModels = new Set<string>();

declare global {
  interface Window {
    __goldlistE2eUncached?: boolean;
  }
}

function e2eUncachedRequested(): boolean {
  try {
    return window.__goldlistE2eUncached === true;
  } catch {
    return false;
  }
}

function fakeCache(model: TranslationModel): ModelCacheStatus {
  const cached = !e2eUncachedRequested() || e2ePreparedModels.has(model.id);
  return {
    supported: true,
    cached,
    unknown: false,
    sizeBytes: model.sizeBytes,
  };
}

export class FakeTranslationService implements TranslationService {
  private readonly listeners = new Set<(status: TranslationStatus) => void>();
  private status: TranslationStatus = { phase: "queued" };
  private engine: TranslationEngine = "local";

  getStatus = (): TranslationStatus => this.status;

  subscribeStatus = (listener: (status: TranslationStatus) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setStatus(status: TranslationStatus): void {
    this.status = status;
    for (const listener of this.listeners) {
      listener(status);
    }
  }

  async translate(
    text: string,
    onProgress?: (progress: TranslationProgress) => void,
  ): Promise<string> {
    if (this.engine === "manual") {
      throw new Error("Manual translation is selected.");
    }
    if (this.engine === "libre" && !navigator.onLine) {
      throw new Error("LibreTranslate is unreachable while offline.");
    }
    this.setStatus({ phase: "queued" });
    onProgress?.({ phase: "queued" });
    await Promise.resolve();
    this.setStatus({ phase: "translating" });
    onProgress?.({ phase: "translating" });
    await Promise.resolve();
    this.setStatus({ phase: "ready" });
    return `${text} (ru)`;
  }

  configure(options: TranslationConfigureOptions): void {
    this.engine = options.engine;
  }

  async prepare(options?: { modelId?: string }): Promise<void> {
    e2ePreparedModels.add(fakeModel(options?.modelId).id);
    this.setStatus({ phase: "ready", progress: 100 });
  }

  cancelPreparation(): void {
    this.setStatus({ phase: "queued" });
  }

  async getPreparationInfo(modelId?: string): Promise<TranslationPreparationInfo> {
    const model = fakeModel(modelId);
    const cache = fakeCache(model);
    return {
      model,
      compatibility: {
        model,
        compatible: true,
        attempts: loadAttemptsFor(model),
      },
      cache,
      needsDownload: !cache.cached,
    };
  }

  async getModelCatalog() {
    return TRANSLATION_MODELS.map((model) => ({
      model,
      compatible: true,
      attempts: loadAttemptsFor(model),
    }));
  }

  async getCapabilities(): Promise<TranslationCapabilities> {
    return fakeCapabilities;
  }

  async getCacheStatus(modelId?: string): Promise<ModelCacheStatus> {
    return fakeCache(fakeModel(modelId));
  }

  async deleteModelCache(modelId?: string): Promise<ModelCacheDeleteResult> {
    e2ePreparedModels.delete(fakeModel(modelId).id);
    return { deleted: true, deletedEntries: 1, fullCache: false };
  }

  async testLibreTranslateConnection(): Promise<void> {}

  setLibreTranslateApiKey(_key: string): void {
    void _key;
  }

  getActiveAttempt(): TranslationLoadAttempt | undefined {
    const model = TRANSLATION_MODELS[0]!;
    return loadAttemptsFor(model)[0];
  }

  getSelectedModel(): TranslationModel {
    return TRANSLATION_MODELS[0]!;
  }

  dispose(): void {
    this.listeners.clear();
  }
}
