import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { GoldlistDatabase } from "@/data/db";
import type { ExampleDraft } from "@/domain/types";
import { SettingsProvider } from "@/app/SettingsContext";
import {
  ServicesProvider,
  type AppServices,
} from "@/services/ServicesContext";
import { AsyncMutex } from "@/services/scheduler";
import type { TranslationCapabilities } from "@/services/translation/capabilities";
import type { ModelCacheStatus } from "@/services/translation/modelCache";
import {
  getTranslationModel,
  loadAttemptsFor,
  TRANSLATION_MODELS,
} from "@/services/translation/models";
import type {
  TranslationService,
  TranslationStatus,
} from "@/services/translation/types";

let databaseCounter = 0;

export function makeTestDatabase(): GoldlistDatabase {
  databaseCounter += 1;
  return new GoldlistDatabase(`goldlist-test-${databaseCounter}-${Date.now()}`);
}

const testCapabilities: TranslationCapabilities = {
  webgpu: true,
  shaderF16: true,
  wasm: true,
  wasmSimd: true,
  wasmThreads: true,
  deviceMemoryGb: 8,
  cacheStorage: true,
};

const cachedStatus: ModelCacheStatus = {
  supported: true,
  cached: true,
  unknown: false,
  sizeBytes: 2_600_000_000,
};

export function makeTranslation(translation = "перевод"): TranslationService {
  let status: TranslationStatus = { phase: "queued" };
  let selectedModelId = TRANSLATION_MODELS[0]!.id;
  const listeners = new Set<(next: TranslationStatus) => void>();
  const setStatus = (next: TranslationStatus) => {
    status = next;
    for (const listener of listeners) {
      listener(next);
    }
  };
  return {
    async translate(text, onProgress) {
      setStatus({ phase: "queued" });
      onProgress?.({ phase: "queued" });
      setStatus({ phase: "translating" });
      onProgress?.({ phase: "translating" });
      setStatus({ phase: "ready" });
      return `${text} (${translation})`;
    },
    getStatus: () => status,
    subscribeStatus(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      listeners.clear();
    },
    configure(options) {
      if (getTranslationModel(options.modelId)) {
        selectedModelId = options.modelId;
      }
    },
    async prepare(options) {
      void options;
      setStatus({ phase: "downloading", progress: 40 });
      await Promise.resolve();
      setStatus({ phase: "ready", progress: 100 });
    },
    cancelPreparation() {
      setStatus({ phase: "queued" });
    },
    async getPreparationInfo(modelId) {
      const model =
        getTranslationModel(modelId ?? selectedModelId) ?? TRANSLATION_MODELS[0]!;
      return {
        model,
        compatibility: {
          model,
          compatible: true,
          attempts: loadAttemptsFor(model),
        },
        cache: cachedStatus,
        needsDownload: false,
      };
    },
    async getModelCatalog() {
      return TRANSLATION_MODELS.map((model) => ({
        model,
        compatible: true,
        attempts: loadAttemptsFor(model),
      }));
    },
    async getCapabilities() {
      return testCapabilities;
    },
    async getCacheStatus(modelId) {
      void modelId;
      return cachedStatus;
    },
    async deleteModelCache() {
      return { deleted: true, deletedEntries: 1, fullCache: false };
    },
    async testLibreTranslateConnection() {},
    setLibreTranslateApiKey() {},
    getActiveAttempt() {
      return loadAttemptsFor(TRANSLATION_MODELS[0]!)[0];
    },
    getSelectedModel() {
      return getTranslationModel(selectedModelId) ?? TRANSLATION_MODELS[0]!;
    },
  };
}

export function makeServices(
  overrides: Partial<AppServices> & { database?: GoldlistDatabase } = {},
): AppServices {
  const database = overrides.database ?? makeTestDatabase();
  return {
    database,
    translation: overrides.translation ?? makeTranslation(),
    examples:
      overrides.examples ??
      (async (word: string): Promise<ExampleDraft[]> => [
        { text: `An example sentence with ${word}.`, source: "tatoeba" },
      ]),
    mutex: overrides.mutex ?? new AsyncMutex(),
  };
}

export function renderProviders({
  services,
  initialEntries = ["/"],
  children,
}: {
  services: AppServices;
  initialEntries?: string[];
  children: ReactNode;
}) {
  return (
    <MemoryRouter initialEntries={initialEntries}>
      <ServicesProvider services={services}>
        <SettingsProvider>{children}</SettingsProvider>
      </ServicesProvider>
    </MemoryRouter>
  );
}
