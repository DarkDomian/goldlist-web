import {
  DEFAULT_LIBRE_TRANSLATE_URL,
  DEFAULT_TRANSLATION_MODEL_ID,
  type TranslationEngine,
} from "@/domain/types";
import {
  evaluateModel,
  evaluateTranslationModels,
  selectTranslationModel,
  type ModelCompatibility,
  type TranslationCapabilities,
} from "./capabilities";
import { detectTranslationCapabilities } from "./capabilityDetection";
import { LocalTranslationService } from "./client";
import { LibreTranslateService } from "./libreTranslate";
import {
  deleteModelCache as defaultDeleteModelCache,
  getModelCacheStatus as defaultGetModelCacheStatus,
  type ModelCacheDeleteResult,
  type ModelCacheStatus,
} from "./modelCache";
import type { TranslationLoadAttempt, TranslationModel } from "./models";
import {
  readLibreTranslateApiKey,
  writeLibreTranslateApiKey,
} from "./secrets";
import type {
  TranslationConfigureOptions,
  TranslationPreparationInfo,
  TranslationPreparationOptions,
  TranslationProgress,
  TranslationService,
  TranslationStatus,
} from "./types";

export class TranslationConsentRequiredError extends Error {
  readonly code = "consent-required";

  constructor(readonly info: TranslationPreparationInfo) {
    super("Download consent is required before using this translation model.");
    this.name = "TranslationConsentRequiredError";
  }
}

export interface TranslationManagerOptions {
  local?: TranslationService;
  libre?: TranslationService;
  detectCapabilities?: () => Promise<TranslationCapabilities>;
  getCacheStatus?: (model: TranslationModel) => Promise<ModelCacheStatus>;
  deleteCache?: (model: TranslationModel) => Promise<ModelCacheDeleteResult>;
  readApiKey?: () => string;
  writeApiKey?: (key: string) => void;
}

export class TranslationManager implements TranslationService {
  private readonly local: TranslationService;
  private readonly libre: TranslationService;
  private readonly detectCapabilities: () => Promise<TranslationCapabilities>;
  private readonly getCacheStatusImpl: (
    model: TranslationModel,
  ) => Promise<ModelCacheStatus>;
  private readonly deleteCacheImpl: (
    model: TranslationModel,
  ) => Promise<ModelCacheDeleteResult>;
  private readonly readApiKey: () => string;
  private readonly writeApiKey: (key: string) => void;

  private config: TranslationConfigureOptions = {
    engine: "local",
    modelId: DEFAULT_TRANSLATION_MODEL_ID,
    libreUrl: DEFAULT_LIBRE_TRANSLATE_URL,
  };
  private capabilities: TranslationCapabilities | undefined;
  private selectedModel: TranslationModel | null = null;
  private preparedModelId: string | undefined;
  private status: TranslationStatus = { phase: "queued" };
  private readonly listeners = new Set<(status: TranslationStatus) => void>();
  private readonly unsubscribers: (() => void)[] = [];

  constructor(options: TranslationManagerOptions = {}) {
    this.local = options.local ?? new LocalTranslationService();
    this.libre =
      options.libre ??
      new LibreTranslateService({
        url: DEFAULT_LIBRE_TRANSLATE_URL,
        apiKey: readLibreTranslateApiKey(),
      });
    this.detectCapabilities =
      options.detectCapabilities ?? detectTranslationCapabilities;
    this.getCacheStatusImpl =
      options.getCacheStatus ?? ((model) => defaultGetModelCacheStatus(model));
    this.deleteCacheImpl =
      options.deleteCache ?? ((model) => defaultDeleteModelCache(model));
    this.readApiKey = options.readApiKey ?? readLibreTranslateApiKey;
    this.writeApiKey = options.writeApiKey ?? writeLibreTranslateApiKey;

    this.unsubscribers.push(
      this.local.subscribeStatus((status) => {
        if (this.config.engine === "local") {
          this.setStatus(status);
        }
      }),
      this.libre.subscribeStatus((status) => {
        if (this.config.engine === "libre") {
          this.setStatus(status);
        }
      }),
    );

    this.configure({
      engine: this.config.engine,
      modelId: this.config.modelId,
      libreUrl: this.config.libreUrl,
    });
  }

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

  configure(options: TranslationConfigureOptions): void {
    const engineChanged = this.config.engine !== options.engine;
    const modelChanged = this.config.modelId !== options.modelId;
    this.config = { ...options };

    if (options.engine === "manual") {
      this.local.cancelPreparation?.();
      this.preparedModelId = undefined;
      this.selectedModel = null;
      this.setStatus({
        phase: "ready",
        message: "Manual translation is selected. Enter the translation yourself.",
      });
      return;
    }

    if (modelChanged || engineChanged) {
      this.local.cancelPreparation?.();
      this.preparedModelId = undefined;
      this.selectedModel = null;
      this.setStatus({ phase: "queued" });
    }

    this.local.configure?.(options);
    this.libre.configure?.(options);
    this.libre.setApiKey?.(this.readApiKey());
  }

  getSelectedModel = (): TranslationModel | null => this.selectedModel;

  getActiveAttempt = (): TranslationLoadAttempt | undefined =>
    this.local.getActiveAttempt?.();

  async getCapabilities(): Promise<TranslationCapabilities> {
    if (!this.capabilities) {
      this.capabilities = await this.detectCapabilities();
    }
    return this.capabilities;
  }

  async getModelCatalog(): Promise<ModelCompatibility[]> {
    return evaluateTranslationModels(await this.getCapabilities());
  }

  private async ensureSelection(modelId?: string): Promise<{
    capabilities: TranslationCapabilities;
    model: TranslationModel | null;
    compatibility: ModelCompatibility | null;
  }> {
    const capabilities = await this.getCapabilities();
    if (!this.selectedModel || (modelId && modelId !== this.selectedModel.id)) {
      const selection = selectTranslationModel(
        capabilities,
        modelId ?? this.config.modelId,
      );
      this.selectedModel = selection.model;
    }
    const model = this.selectedModel;
    const compatibility = model ? evaluateModel(model, capabilities) : null;
    return { capabilities, model, compatibility };
  }

  async getPreparationInfo(modelId?: string): Promise<TranslationPreparationInfo> {
    const { model, compatibility } = await this.ensureSelection(modelId);
    if (!model || !compatibility) {
      throw new Error("No compatible translation model is available.");
    }
    const cache = await this.getCacheStatusImpl(model);
    return {
      model,
      compatibility,
      cache,
      needsDownload: !cache.cached,
    };
  }

  async getCacheStatus(modelId?: string): Promise<ModelCacheStatus> {
    const { model } = await this.ensureSelection(modelId);
    if (!model) {
      throw new Error("No translation model is selected.");
    }
    return this.getCacheStatusImpl(model);
  }

  async deleteModelCache(modelId?: string): Promise<ModelCacheDeleteResult> {
    const { model } = await this.ensureSelection(modelId);
    if (!model) {
      throw new Error("No translation model is selected.");
    }
    if (this.preparedModelId === model.id) {
      this.local.cancelPreparation?.();
      this.preparedModelId = undefined;
    }
    return this.deleteCacheImpl(model);
  }

  async prepare(options: TranslationPreparationOptions = {}): Promise<void> {
    if (this.config.engine !== "local") {
      return;
    }

    const info = await this.getPreparationInfo(options.modelId);
    if (!info.compatibility.compatible) {
      throw new Error(
        info.compatibility.reason ?? "This translation model is not supported.",
      );
    }
    if (
      this.preparedModelId === info.model.id &&
      this.local.getStatus().phase === "ready"
    ) {
      return;
    }
    if (info.needsDownload && !options.consent) {
      throw new TranslationConsentRequiredError(info);
    }

    try {
      await this.local.prepare?.({
        modelId: info.model.id,
        consent: options.consent,
      });
      this.preparedModelId = info.model.id;
    } catch (error) {
      this.preparedModelId = undefined;
      const message =
        error instanceof Error ? error.message : "Model preparation failed.";
      this.setStatus({ phase: "error", message });
      throw error;
    }
  }

  cancelPreparation(): void {
    this.local.cancelPreparation?.();
    this.preparedModelId = undefined;
  }

  async translate(
    text: string,
    onProgress?: (progress: TranslationProgress) => void,
  ): Promise<string> {
    if (this.config.engine === "manual") {
      throw new Error(
        "Manual translation is selected. Enter the translation yourself.",
      );
    }
    if (this.config.engine === "libre") {
      return this.libre.translate(text, onProgress);
    }

    await this.prepare({ consent: false });
    return this.local.translate(text, onProgress);
  }

  async testLibreTranslateConnection(): Promise<void> {
    const service = this.libre as TranslationService & {
      testConnection?: () => Promise<void>;
    };
    await service.testConnection?.();
  }

  setLibreTranslateApiKey(key: string): void {
    this.writeApiKey(key);
    this.libre.setApiKey?.(key);
  }

  setEngine(engine: TranslationEngine): void {
    this.configure({ ...this.config, engine });
  }

  dispose(): void {
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
    this.unsubscribers.length = 0;
    this.listeners.clear();
    this.local.dispose();
    this.libre.dispose();
  }
}
