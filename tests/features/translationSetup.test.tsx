import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GoldlistDatabase } from "@/data/db";
import { DEFAULT_SETTINGS } from "@/domain/types";
import {
  TranslationSetup,
} from "@/features/translation/TranslationSetup";
import {
  useTranslationSetup,
  type TranslationSetupPersistence,
  type TranslationSetupState,
  type TranslationSetupVariant,
} from "@/features/translation/useTranslationSetup";
import type { ModelCacheDeleteResult } from "@/services/translation/modelCache";
import {
  getTranslationModel,
  loadAttemptsFor,
  TRANSLATION_MODELS,
} from "@/services/translation/models";
import type { TranslationService } from "@/services/translation/types";
import { makeServices, makeTranslation, renderProviders } from "../helpers";

let database: GoldlistDatabase;

beforeEach(() => {
  database = makeServices().database;
});

afterEach(async () => {
  await database.delete();
});

interface SetupServiceOptions {
  compatibleIds?: string[];
  cachedIds?: string[];
  prepareImpl?: () => Promise<void>;
  cacheError?: string;
  connectionError?: string;
}

function setupService({
  compatibleIds,
  cachedIds,
  prepareImpl,
  cacheError,
  connectionError,
}: SetupServiceOptions = {}) {
  const base = makeTranslation();
  const compatible = new Set(
    compatibleIds ?? TRANSLATION_MODELS.map((model) => model.id),
  );
  const cached = new Set(cachedIds ?? TRANSLATION_MODELS.map((model) => model.id));
  const prepare = vi.fn(async (options?: { modelId?: string }) => {
    if (prepareImpl) {
      await prepareImpl();
    }
    cached.add(options?.modelId ?? TRANSLATION_MODELS[0]!.id);
  });
  const deleteModelCache = vi.fn(
    async (modelId?: string): Promise<ModelCacheDeleteResult> => {
      cached.delete(modelId ?? TRANSLATION_MODELS[0]!.id);
      return { deleted: true, deletedEntries: 1, fullCache: false };
    },
  );
  const setLibreTranslateApiKey = vi.fn();
  const testLibreTranslateConnection = vi.fn(async () => {
    if (connectionError) {
      throw new Error(connectionError);
    }
  });

  const service: TranslationService = {
    ...base,
    getModelCatalog: async () =>
      TRANSLATION_MODELS.map((model) => ({
        model,
        compatible: compatible.has(model.id),
        reason: compatible.has(model.id)
          ? undefined
          : "WebGPU is not available on this device.",
        attempts: loadAttemptsFor(model),
      })),
    getPreparationInfo: async (modelId) => {
      const requested =
        getTranslationModel(modelId ?? "") ?? TRANSLATION_MODELS[0]!;
      return {
        model: requested,
        compatibility: {
          model: requested,
          compatible: compatible.has(requested.id),
          reason: compatible.has(requested.id)
            ? undefined
            : "WebGPU is not available on this device.",
          attempts: loadAttemptsFor(requested),
        },
        cache: {
          supported: true,
          cached: cached.has(requested.id),
          unknown: false,
          sizeBytes: requested.sizeBytes,
        },
        needsDownload: !cached.has(requested.id),
      };
    },
    getCacheStatus: async (modelId) => {
      if (cacheError) {
        throw new Error(cacheError);
      }
      const model =
        getTranslationModel(modelId ?? "") ?? TRANSLATION_MODELS[0]!;
      return {
        supported: true,
        cached: cached.has(model.id),
        unknown: false,
        sizeBytes: model.sizeBytes,
      };
    },
    prepare,
    deleteModelCache,
    setLibreTranslateApiKey,
    testLibreTranslateConnection,
  };

  return {
    service,
    prepare,
    deleteModelCache,
    setLibreTranslateApiKey,
    testLibreTranslateConnection,
    addCached(modelId: string) {
      cached.add(modelId);
    },
  };
}

function renderSetup({
  variant = "settings",
  persistence = { mode: "deferred" },
  translation,
}: {
  variant?: TranslationSetupVariant;
  persistence?: TranslationSetupPersistence;
  translation?: TranslationService;
} = {}) {
  const latest: { current: TranslationSetupState | null } = { current: null };

  function Harness() {
    const setup = useTranslationSetup({ variant, persistence });
    latest.current = setup;
    return <TranslationSetup setup={setup} variant={variant} />;
  }

  const view = render(
    renderProviders({
      services: makeServices({ database, translation }),
      children: <Harness />,
    }),
  );
  return { latest, view };
}

function engineButton(name: string) {
  return within(
    screen.getByRole("group", { name: "Translation engine" }),
  ).getByRole("button", { name });
}

async function waitForCatalog(latest: { current: TranslationSetupState | null }) {
  await waitFor(() => expect(latest.current?.catalog).toHaveLength(3));
}

describe("useTranslationSetup", () => {
  it("offers all three modes and persists immediately when configured", async () => {
    const save = vi.fn(async () => undefined);
    const { latest } = renderSetup({
      variant: "settings",
      persistence: { mode: "immediate", save },
    });
    await waitForCatalog(latest);

    expect(latest.current?.ready).toBe(true);
    await userEvent.click(engineButton("Manual"));

    expect(latest.current?.engine).toBe("manual");
    expect(latest.current?.ready).toBe(true);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ translationEngine: "manual" }),
    );
  });

  it("keeps deferred onboarding changes in the draft until commit", async () => {
    const save = vi.fn(async () => undefined);
    const { latest } = renderSetup({
      variant: "onboarding",
      persistence: { mode: "deferred" },
    });
    await waitForCatalog(latest);

    await userEvent.click(engineButton("LibreTranslate"));
    await userEvent.click(engineButton("Manual"));

    expect(save).not.toHaveBeenCalled();
    expect(latest.current?.engine).toBe("manual");
    expect(latest.current?.commit()).toEqual({
      translationEngine: "manual",
      translationModelId: DEFAULT_SETTINGS.translationModelId,
      libreTranslateUrl: DEFAULT_SETTINGS.libreTranslateUrl,
    });
  });

  it("derives readiness for cached, uncached, remote, and manual modes", async () => {
    const { latest } = renderSetup({
      translation: setupService({ cachedIds: [] }).service,
    });
    await waitForCatalog(latest);

    expect(latest.current?.ready).toBe(false);
    await userEvent.click(engineButton("LibreTranslate"));
    expect(latest.current?.ready).toBe(true);
    await userEvent.click(engineButton("Manual"));
    expect(latest.current?.ready).toBe(true);
    await userEvent.click(engineButton("Local model"));
    expect(latest.current?.ready).toBe(false);
  });

  it("auto-selects the best compatible model during onboarding", async () => {
    const { latest } = renderSetup({
      variant: "onboarding",
      translation: setupService({
        compatibleIds: ["translategemma-4b-q4-wasm"],
        cachedIds: ["translategemma-4b-q4-wasm"],
      }).service,
    });
    await waitForCatalog(latest);

    expect(latest.current?.modelId).toBe("translategemma-4b-q4-wasm");
    expect(latest.current?.ready).toBe(true);
  });

  it("disables incompatible models with a reason and reports catalog failures", async () => {
    const incompatible = setupService({
      compatibleIds: ["translategemma-4b-q4-wasm"],
      cachedIds: ["translategemma-4b-q4-wasm"],
    });
    const first = renderSetup({ translation: incompatible.service });
    await waitForCatalog(first.latest);

    expect(
      await screen.findByRole("radio", { name: /TranslateGemma 4B · WebGPU/ }),
    ).toBeDisabled();
    expect(screen.getAllByText(/WebGPU is not available/).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(
        /Large multilingual chat model with the highest translation quality/,
      ).length,
    ).toBeGreaterThan(0);
    first.view.unmount();

    const failing = setupService();
    failing.service.getModelCatalog = async () => {
      throw new Error("Could not inspect this device.");
    };
    const second = renderSetup({ translation: failing.service });
    expect(
      await screen.findByText("Could not inspect this device."),
    ).toBeInTheDocument();
    expect(second.latest.current?.ready).toBe(false);
  });

  it("shows coverage, size, backend, and guidance for every model", async () => {
    const { latest } = renderSetup({ variant: "onboarding" });
    await waitForCatalog(latest);

    expect(screen.getByText(/English → Russian only/)).toBeInTheDocument();
    expect(
      screen.getAllByText(/Multilingual · tested English → Russian/),
    ).toHaveLength(2);
    expect(
      screen.getByText(/Compact fixed-pair translation model for English to Russian/),
    ).toBeInTheDocument();
    expect(screen.getByText(/120 MB/)).toBeInTheDocument();
    expect(screen.getAllByText(/WebAssembly/).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/small download and lower memory use/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/larger footprint and slower translation/),
    ).toHaveLength(1);
    expect(
      screen.getByText(/highest translation quality/),
    ).toBeInTheDocument();
  });

  it("reports cache inspection failure without changing the selection", async () => {
    const { latest } = renderSetup({
      variant: "settings",
      translation: setupService({ cacheError: "Cache check failed." }).service,
    });
    await waitForCatalog(latest);

    await userEvent.click(
      screen.getByRole("radio", { name: /TranslateGemma 4B · WebAssembly/ }),
    );

    expect(await screen.findByText("Cache check failed.")).toBeInTheDocument();
    expect(latest.current?.modelId).toBe(DEFAULT_SETTINGS.translationModelId);
  });

  it("asks for consent before downloading an uncached model and keeps the previous model on cancel", async () => {
    const service = setupService({
      cachedIds: ["translategemma-4b-q4f16-webgpu"],
    });
    const { latest } = renderSetup({
      variant: "settings",
      translation: service.service,
    });
    await waitForCatalog(latest);

    await userEvent.click(
      screen.getByRole("radio", { name: /TranslateGemma 4B · WebAssembly/ }),
    );

    expect(
      await screen.findByRole("alertdialog", {
        name: "Download translation model?",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/about 2\.3 GB of storage/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel download" }));

    expect(latest.current?.modelId).toBe(DEFAULT_SETTINGS.translationModelId);
    expect(latest.current?.notice).toMatch(/Download cancelled/);
    expect(service.prepare).not.toHaveBeenCalled();
  });

  it("prepares after consent and keeps manual recovery available after a failure", async () => {
    let attempts = 0;
    const service = setupService({
      cachedIds: [],
      prepareImpl: async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error("Download failed.");
        }
      },
    });
    const { latest } = renderSetup({
      variant: "onboarding",
      translation: service.service,
    });
    await waitForCatalog(latest);

    await userEvent.click(
      screen.getByRole("button", { name: "Download and prepare" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Download and use" }));

    expect(await screen.findByText("Download failed.")).toBeInTheDocument();
    expect(latest.current?.ready).toBe(false);

    await userEvent.click(
      screen.getByRole("button", { name: "Download and prepare" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Download and use" }));

    await waitFor(() => expect(latest.current?.ready).toBe(true));
    expect(service.prepare).toHaveBeenCalledTimes(2);
    expect(latest.current?.preparedThisSession).toBe(true);
  });

  it("cancels preparation and exposes the same recovery choices", async () => {
    const cancel = vi.fn();
    const neverFinishes = vi.fn(
      () => new Promise<void>(() => undefined),
    );
    const service = setupService({ cachedIds: [] });
    service.service.prepare = neverFinishes;
    service.service.cancelPreparation = cancel;
    const { latest } = renderSetup({
      variant: "onboarding",
      translation: service.service,
    });
    await waitForCatalog(latest);

    await userEvent.click(
      screen.getByRole("button", { name: "Download and prepare" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Download and use" }));
    expect(screen.getByText(/Preparing translation/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel download" }));

    expect(cancel).toHaveBeenCalled();
    expect(latest.current?.preparing).toBe(false);
    expect(screen.getByText("Preparation cancelled.")).toBeInTheDocument();
    expect(engineButton("Manual")).toBeEnabled();
    await userEvent.click(engineButton("Manual"));
    expect(latest.current?.ready).toBe(true);
  });

  it("deletes cached model files and reports the result", async () => {
    const service = setupService();
    const { latest } = renderSetup({
      variant: "settings",
      translation: service.service,
    });
    await waitForCatalog(latest);
    await screen.findByText("Downloaded");

    await userEvent.click(
      screen.getByRole("button", { name: "Delete downloaded model" }),
    );

    expect(service.deleteModelCache).toHaveBeenCalledWith(
      DEFAULT_SETTINGS.translationModelId,
    );
    expect(latest.current?.notice).toMatch(/Notebook data was not changed/);
  });

  it("validates the endpoint, saves it immediately, and tests the connection", async () => {
    const save = vi.fn(async () => undefined);
    const service = setupService({
      connectionError: "LibreTranslate is unavailable right now.",
    });
    const { latest } = renderSetup({
      variant: "settings",
      persistence: { mode: "immediate", save },
      translation: service.service,
    });
    await waitForCatalog(latest);
    await userEvent.click(engineButton("LibreTranslate"));

    const endpoint = await screen.findByLabelText("LibreTranslate endpoint");
    await userEvent.clear(endpoint);
    await userEvent.type(endpoint, "not a url");
    await userEvent.click(screen.getByRole("button", { name: "Save endpoint" }));

    expect(latest.current?.error).toMatch(/valid endpoint URL/);
    expect(save).not.toHaveBeenCalledWith(
      expect.objectContaining({ libreTranslateUrl: "not a url" }),
    );

    await userEvent.clear(endpoint);
    await userEvent.type(endpoint, "https://translate.example/");
    await userEvent.click(screen.getByRole("button", { name: "Save endpoint" }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          libreTranslateUrl: "https://translate.example",
        }),
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Test connection" }));
    expect(
      await screen.findByText("LibreTranslate is unavailable right now."),
    ).toBeInTheDocument();
  });

  it("keeps valid endpoint changes in the deferred draft without saving", async () => {
    const save = vi.fn(async () => undefined);
    const { latest } = renderSetup({
      variant: "settings",
      persistence: { mode: "deferred" },
      translation: setupService().service,
    });
    await waitForCatalog(latest);
    await userEvent.click(engineButton("LibreTranslate"));

    const endpoint = await screen.findByLabelText("LibreTranslate endpoint");
    await userEvent.clear(endpoint);
    await userEvent.type(endpoint, "https://translate.example/");
    await userEvent.click(screen.getByRole("button", { name: "Save endpoint" }));

    expect(save).not.toHaveBeenCalled();
    expect(latest.current?.libreUrl).toBe("https://translate.example");
    expect(latest.current?.commit().libreTranslateUrl).toBe(
      "https://translate.example",
    );
  });

  it("saves the API key for the session without showing it", async () => {
    const service = setupService();
    const { latest } = renderSetup({
      variant: "settings",
      translation: service.service,
    });
    await waitForCatalog(latest);
    await userEvent.click(engineButton("LibreTranslate"));

    const key = await screen.findByLabelText("API key (optional)");
    await userEvent.type(key, "super-secret");
    await userEvent.click(
      screen.getByRole("button", { name: "Save key for session" }),
    );

    expect(service.setLibreTranslateApiKey).toHaveBeenCalledWith("super-secret");
    expect(latest.current?.libreKey).toBe("");
    expect(latest.current?.libreKeySaved).toBe(true);
    expect(key).toHaveValue("");
    expect(key).toHaveAttribute("placeholder", "Saved for this session");
    expect(document.body).not.toHaveTextContent("super-secret");
  });
});

describe("TranslationSetup variants", () => {
  it("shows the same engine options and failure message in both variants", async () => {
    const failing = setupService({
      cachedIds: [],
      prepareImpl: async () => {
        throw new Error("Preparation failed identically.");
      },
    });
    const first = renderSetup({
      variant: "onboarding",
      translation: failing.service,
    });
    await waitForCatalog(first.latest);
    expect(
      within(screen.getByRole("group", { name: "Translation engine" })).getAllByRole(
        "button",
      ),
    ).toHaveLength(3);
    await userEvent.click(
      screen.getByRole("button", { name: "Download and prepare" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Download and use" }));
    expect(
      await screen.findByText("Preparation failed identically."),
    ).toBeInTheDocument();
    first.view.unmount();

    const second = renderSetup({
      variant: "settings",
      translation: setupService({
        cachedIds: [],
        prepareImpl: async () => {
          throw new Error("Preparation failed identically.");
        },
      }).service,
    });
    await waitForCatalog(second.latest);
    expect(
      within(screen.getByRole("group", { name: "Translation engine" })).getAllByRole(
        "button",
      ),
    ).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Prepare model" }));
    await userEvent.click(screen.getByRole("button", { name: "Download and use" }));
    expect(
      await screen.findByText("Preparation failed identically."),
    ).toBeInTheDocument();
  });

  it("hides cache diagnostics and deletion during onboarding but shows them in Settings", async () => {
    const onboarding = renderSetup({ variant: "onboarding" });
    await waitForCatalog(onboarding.latest);
    expect(screen.queryByText("Active model")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete downloaded model" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/WebGPU.*WebAssembly/)).not.toBeInTheDocument();
    onboarding.view.unmount();

    const settings = renderSetup({ variant: "settings" });
    await waitForCatalog(settings.latest);
    expect(screen.getByText("Active model")).toBeInTheDocument();
    expect(screen.getByText("Backend")).toBeInTheDocument();
    expect(screen.getByText("Cache")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Delete downloaded model" }),
    ).toBeInTheDocument();
  });

  it("shows the three-mode selector, progress, and cancel controls", async () => {
    const service = setupService({ cachedIds: [] });
    service.service.prepare = vi.fn(() => new Promise<void>(() => undefined));
    const { latest } = renderSetup({
      variant: "onboarding",
      translation: service.service,
    });
    await waitForCatalog(latest);

    expect(engineButton("Local model")).toBeInTheDocument();
    expect(engineButton("LibreTranslate")).toBeInTheDocument();
    expect(engineButton("Manual")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Download and prepare" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Download and use" }));
    expect(screen.getByText(/Preparing translation/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel download" }),
    ).toBeInTheDocument();
  });
});
