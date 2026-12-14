import { describe, expect, it, vi } from "vitest";
import type { TranslationCapabilities } from "@/services/translation/capabilities";
import {
  TranslationConsentRequiredError,
  TranslationManager,
} from "@/services/translation/manager";
import type { ModelCacheStatus } from "@/services/translation/modelCache";
import type { TranslationService, TranslationStatus } from "@/services/translation/types";

const webgpuCapabilities: TranslationCapabilities = {
  webgpu: true,
  shaderF16: true,
  wasm: true,
  wasmSimd: true,
  wasmThreads: true,
  deviceMemoryGb: 8,
  cacheStorage: true,
};

const wasmCapabilities: TranslationCapabilities = {
  ...webgpuCapabilities,
  webgpu: false,
  shaderF16: false,
  deviceMemoryGb: 4,
};

const cached: ModelCacheStatus = {
  supported: true,
  cached: true,
  unknown: false,
  sizeBytes: 2_600_000_000,
};

const uncached: ModelCacheStatus = { ...cached, cached: false };

function makeLocal() {
  let status: TranslationStatus = { phase: "queued" };
  const listeners = new Set<(status: TranslationStatus) => void>();
  const setStatus = (next: TranslationStatus) => {
    status = next;
    for (const listener of listeners) listener(next);
  };
  const local = {
    translate: vi.fn(async (text: string) => `${text} (ru)`),
    getStatus: vi.fn(() => status),
    subscribeStatus: vi.fn((listener: (next: TranslationStatus) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    dispose: vi.fn(),
    configure: vi.fn(),
    prepare: vi.fn(async () => {
      setStatus({ phase: "ready", progress: 100 });
    }),
    cancelPreparation: vi.fn(),
    getActiveAttempt: vi.fn(() => ({
      modelId: "model",
      backend: "webgpu" as const,
      dtype: "q4f16" as const,
      task: "text-generation" as const,
    })),
  };
  return local;
}

function makeLibre() {
  return {
    translate: vi.fn(async (text: string) => `${text} (libre)`),
    getStatus: vi.fn((): TranslationStatus => ({ phase: "queued" })),
    subscribeStatus: vi.fn(() => () => undefined),
    dispose: vi.fn(),
    configure: vi.fn(),
    setApiKey: vi.fn(),
    testConnection: vi.fn(async () => undefined),
  } satisfies TranslationService & { testConnection: () => Promise<void> };
}

function makeManager({
  local = makeLocal(),
  libre = makeLibre(),
  capabilities = webgpuCapabilities,
  cache = cached,
}: {
  local?: ReturnType<typeof makeLocal>;
  libre?: ReturnType<typeof makeLibre>;
  capabilities?: TranslationCapabilities;
  cache?: ModelCacheStatus;
} = {}) {
  const deleteCache = vi.fn(async () => ({
    deleted: true,
    deletedEntries: 1,
    fullCache: false,
  }));
  const manager = new TranslationManager({
    local,
    libre,
    detectCapabilities: async () => capabilities,
    getCacheStatus: async () => cache,
    deleteCache,
    readApiKey: () => "session-key",
    writeApiKey: vi.fn(),
  });
  return { manager, local, libre, deleteCache };
}

describe("TranslationManager", () => {
  it("falls back to the WebAssembly model when WebGPU is unavailable", async () => {
    const { manager } = makeManager({ capabilities: wasmCapabilities });
    manager.configure({
      engine: "local",
      modelId: "translategemma-4b-q4f16-webgpu",
      libreUrl: "https://translate.example",
    });

    const info = await manager.getPreparationInfo();
    expect(info.model.backend).toBe("wasm");
    expect(info.compatibility.compatible).toBe(true);
    const catalog = await manager.getModelCatalog();
    expect(
      catalog.find((item) => item.model.backend === "webgpu")?.reason,
    ).toContain("WebGPU");
  });

  it("requires consent before downloading an uncached model", async () => {
    const { manager, local } = makeManager({ cache: uncached });

    await expect(manager.prepare()).rejects.toBeInstanceOf(
      TranslationConsentRequiredError,
    );
    expect(local.prepare).not.toHaveBeenCalled();

    await manager.prepare({ consent: true });
    expect(local.prepare).toHaveBeenCalledWith({
      modelId: "translategemma-4b-q4f16-webgpu",
      consent: true,
    });
  });

  it("prepares a cached model without asking for consent", async () => {
    const { manager, local } = makeManager();
    await manager.prepare();
    expect(local.prepare).toHaveBeenCalledWith({
      modelId: "translategemma-4b-q4f16-webgpu",
      consent: undefined,
    });
  });

  it("translates locally only after preparation", async () => {
    const { manager, local } = makeManager();
    await expect(manager.translate("curious")).resolves.toBe("curious (ru)");
    expect(local.prepare).toHaveBeenCalled();
    expect(local.translate).toHaveBeenCalledWith("curious", undefined);
  });

  it("refuses local translation when the uncached model needs consent", async () => {
    const { manager, local } = makeManager({ cache: uncached });
    await expect(manager.translate("curious")).rejects.toBeInstanceOf(
      TranslationConsentRequiredError,
    );
    expect(local.translate).not.toHaveBeenCalled();
  });

  it("uses LibreTranslate without loading a local model", async () => {
    const { manager, local, libre } = makeManager();
    manager.configure({
      engine: "libre",
      modelId: "translategemma-4b-q4f16-webgpu",
      libreUrl: "https://translate.example",
    });

    await expect(manager.translate("curious")).resolves.toBe("curious (libre)");
    expect(libre.translate).toHaveBeenCalled();
    expect(local.translate).not.toHaveBeenCalled();
  });

  it("configures manual mode without loading or calling a provider", async () => {
    const { manager, local, libre } = makeManager();
    await manager.prepare({ consent: true });
    manager.configure({
      engine: "manual",
      modelId: "translategemma-4b-q4f16-webgpu",
      libreUrl: "https://translate.example",
    });

    expect(local.cancelPreparation).toHaveBeenCalled();
    expect(manager.getSelectedModel()).toBeNull();
    expect(manager.getStatus()).toEqual(
      expect.objectContaining({ phase: "ready" }),
    );

    await manager.prepare({ consent: true });
    await expect(manager.translate("curious")).rejects.toThrow(
      /Manual translation is selected/,
    );
    expect(local.prepare).toHaveBeenCalledTimes(1);
    expect(local.translate).not.toHaveBeenCalled();
    expect(libre.translate).not.toHaveBeenCalled();
  });

  it("cancels local preparation when the engine changes", async () => {
    const { manager, local } = makeManager();
    await manager.prepare({ consent: true });
    manager.configure({
      engine: "libre",
      modelId: "translategemma-4b-q4f16-webgpu",
      libreUrl: "https://translate.example",
    });
    expect(local.cancelPreparation).toHaveBeenCalled();
  });

  it("updates the LibreTranslate URL and session key", () => {
    const { manager, libre } = makeManager();
    manager.configure({
      engine: "libre",
      modelId: "translategemma-4b-q4f16-webgpu",
      libreUrl: "https://new.example",
    });
    expect(libre.configure).toHaveBeenLastCalledWith(
      expect.objectContaining({ libreUrl: "https://new.example" }),
    );

    manager.setLibreTranslateApiKey("new-key");
    expect(libre.setApiKey).toHaveBeenCalledWith("new-key");
  });

  it("deletes only the selected model cache", async () => {
    const { manager, deleteCache, local } = makeManager();
    await manager.prepare({ consent: true });
    await expect(manager.deleteModelCache()).resolves.toMatchObject({
      deleted: true,
    });
    expect(deleteCache).toHaveBeenCalledWith(
      expect.objectContaining({ id: "translategemma-4b-q4f16-webgpu" }),
    );
    expect(local.cancelPreparation).toHaveBeenCalled();
  });

  it("exposes catalog compatibility and capability summaries", async () => {
    const { manager } = makeManager({ capabilities: wasmCapabilities });
    const catalog = await manager.getModelCatalog();
    expect(catalog).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          compatible: true,
          model: expect.objectContaining({ backend: "wasm" }),
        }),
        expect.objectContaining({
          compatible: false,
          model: expect.objectContaining({ backend: "webgpu" }),
        }),
      ]),
    );
    expect((await manager.getCapabilities()).webgpu).toBe(false);
  });
});
