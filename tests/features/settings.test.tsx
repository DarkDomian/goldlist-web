import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "@/features/settings/SettingsPage";
import { createCard } from "@/data/cardRepository";
import type { GoldlistDatabase } from "@/data/db";
import type { Snapshot } from "@/data/portability";
import { getSettings } from "@/data/settingsRepository";
import { DEFAULT_SETTINGS } from "@/domain/types";
import type {
  ModelCompatibility,
  TranslationCapabilities,
} from "@/services/translation/capabilities";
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
import type { UpdateService, UpdateState } from "@/services/updates";
import { makeServices, makeTranslation, renderProviders } from "../helpers";

let database: GoldlistDatabase;

beforeEach(() => {
  database = makeServices().database;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:snapshot"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  await database.delete();
});

const timestamp = "2026-11-15T12:00:00.000Z";

function makeSnapshot(word = "imported"): Snapshot {
  return {
    schemaVersion: 1,
    exportedAt: timestamp,
    appVersion: "0.1.0",
    payload: {
      settings: { ...DEFAULT_SETTINGS, theme: "dark" },
      cards: [
        {
          id: `card-${word}`,
          word,
          wordKey: word,
          translation: `${word} translation`,
          status: "copper",
          createdAt: timestamp,
          statusChangedAt: timestamp,
          scheduledFor: null,
        },
      ],
      examples: [
        {
          id: `example-${word}`,
          cardId: `card-${word}`,
          text: `An example with ${word}.`,
          source: "tatoeba",
        },
      ],
      attempts: [
        {
          id: `attempt-${word}`,
          cardId: `card-${word}`,
          attemptedAt: timestamp,
          userAnswer: `${word} translation`,
          expectedAnswer: `${word} translation`,
          isCorrect: true,
          previousStatus: "copper",
          resultingStatus: "silver",
        },
      ],
    },
  };
}

function fileFor(snapshot: Snapshot): File {
  return new File([JSON.stringify(snapshot)], "goldlist-export.json", {
    type: "application/json",
  });
}

async function upload(snapshot: Snapshot) {
  await userEvent.upload(screen.getByLabelText("Import data file"), fileFor(snapshot));
  expect(await screen.findByText("Ready to import")).toBeInTheDocument();
}

function renderSettings(
  translation?: TranslationService,
  updates?: UpdateService,
) {
  return render(
    renderProviders({
      services: makeServices({ database, translation }),
      initialEntries: ["/settings"],
      children: <SettingsPage updates={updates} />,
    }),
  );
}

function fakeUpdates(initial: Partial<UpdateState> = {}) {
  let state: UpdateState = {
    status: "idle",
    currentVersion: "test-version",
    currentBuildId: "test-build",
    availableVersion: null,
    availableBuildId: null,
    dismissed: false,
    manual: false,
    error: null,
    lastCheckedAt: null,
    ...initial,
  };
  const listeners = new Set<() => void>();
  const update = (patch: Partial<UpdateState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };
  const checkForUpdate = vi.fn(async () => {
    update({ status: "up-to-date", manual: true });
    return state;
  });
  const applyUpdate = vi.fn(() => true);
  const service = {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState: () => state,
    checkForUpdate,
    applyUpdate,
    dismiss: vi.fn(),
    isDismissed: () => false,
  } as unknown as UpdateService;
  return { service, update, checkForUpdate, applyUpdate };
}

const allCapabilities: TranslationCapabilities = {
  webgpu: true,
  shaderF16: true,
  wasm: true,
  wasmSimd: true,
  wasmThreads: true,
  deviceMemoryGb: 8,
  cacheStorage: true,
};

function settingsTranslation({
  capabilities = allCapabilities,
  incompatibleWebgpu = false,
  uncached = [],
  connectionError,
}: {
  capabilities?: TranslationCapabilities;
  incompatibleWebgpu?: boolean;
  uncached?: string[];
  connectionError?: string;
} = {}) {
  const base = makeTranslation();
  const cached = new Set(
    TRANSLATION_MODELS.map((model) => model.id).filter(
      (id) => !uncached.includes(id),
    ),
  );
  const catalog = (): ModelCompatibility[] =>
    TRANSLATION_MODELS.map((model) => {
      const compatible = !(incompatibleWebgpu && model.backend === "webgpu");
      return {
        model,
        compatible,
        reason: compatible ? undefined : "WebGPU is not available on this device.",
        attempts: compatible ? loadAttemptsFor(model) : [],
      };
    });
  const cacheFor = (modelId: string): ModelCacheStatus => {
    const model = getTranslationModel(modelId) ?? TRANSLATION_MODELS[0]!;
    return {
      supported: true,
      cached: cached.has(model.id),
      unknown: false,
      sizeBytes: model.sizeBytes,
    };
  };
  const prepare = vi.fn(async () => {
    cached.add("translategemma-4b-q4f16-webgpu");
    cached.add("translategemma-4b-q4-wasm");
  });
  const deleteModelCache = vi.fn(async (modelId?: string) => {
    const model = getTranslationModel(modelId ?? "") ?? TRANSLATION_MODELS[0]!;
    cached.delete(model.id);
    return { deleted: true, deletedEntries: 1, fullCache: false };
  });
  let status: TranslationStatus = { phase: "queued" };
  const listeners = new Set<(next: TranslationStatus) => void>();
  const service: TranslationService = {
    ...base,
    getStatus: () => status,
    subscribeStatus: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getCapabilities: async () => capabilities,
    getModelCatalog: async () => catalog(),
    getCacheStatus: async (modelId) => cacheFor(modelId ?? ""),
    getPreparationInfo: async (modelId) => {
      const requested =
        getTranslationModel(modelId ?? "") ?? TRANSLATION_MODELS[0]!;
      const items = catalog();
      const requestedCompat = items.find((item) => item.model.id === requested.id)!;
      const selected = requestedCompat.compatible
        ? requestedCompat
        : items.find((item) => item.compatible)!;
      status = { phase: "queued" };
      for (const listener of listeners) listener(status);
      return {
        model: selected.model,
        compatibility: selected,
        cache: cacheFor(selected.model.id),
        needsDownload: !cached.has(selected.model.id),
      };
    },
    prepare,
    deleteModelCache,
    testLibreTranslateConnection: async () => {
      if (connectionError) {
        throw new Error(connectionError);
      }
    },
  };
  return { service, prepare, deleteModelCache, cached };
}

describe("SettingsPage", () => {
  it("shows the app version and fixed language pair", async () => {
    renderSettings();
    expect(await screen.findByText("Make it comfortable")).toBeInTheDocument();
    expect(screen.getByText("test-version")).toBeInTheDocument();
    expect(screen.getByText("Russian")).toBeInTheDocument();
    expect(screen.getByText("English")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("reports when the installed app is up to date", async () => {
    const { service } = fakeUpdates();
    renderSettings(undefined, service);
    await screen.findByText("Make it comfortable");

    await userEvent.click(
      screen.getByRole("button", { name: "Check for updates" }),
    );

    expect(
      await screen.findByText("You are running the latest version."),
    ).toBeInTheDocument();
  });

  it("shows an available update and can start it", async () => {
    const { service, applyUpdate } = fakeUpdates({
      status: "available",
      availableVersion: "0.2.0",
      availableBuildId: "build-2",
    });
    renderSettings(undefined, service);
    await screen.findByText("Make it comfortable");

    expect(screen.getByText("Available version")).toBeInTheDocument();
    expect(screen.getByText("0.2.0")).toBeInTheDocument();
    expect(
      screen.getByText("Version 0.2.0 is ready to install."),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Update now" }));
    expect(applyUpdate).toHaveBeenCalledTimes(1);
  });

  it("reports a failed update check", async () => {
    const { service, update } = fakeUpdates();
    vi.mocked(service.checkForUpdate).mockImplementationOnce(async () => {
      update({
        status: "error",
        manual: true,
        error: "network down",
      });
      return service.getState();
    });
    renderSettings(undefined, service);
    await screen.findByText("Make it comfortable");

    await userEvent.click(
      screen.getByRole("button", { name: "Check for updates" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not check for updates. network down",
    );
  });

  it("changes and persists the theme", async () => {
    const view = renderSettings();
    await screen.findByText("Make it comfortable");

    await userEvent.click(screen.getByRole("button", { name: "Dark" }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    expect((await getSettings(database)).theme).toBe("dark");

    view.unmount();
    renderSettings();
    await screen.findByText("Make it comfortable");
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
  });

  it("offers a system theme that follows the device", async () => {
    const listeners = new Set<() => void>();
    const mediaState = {
      matches: false,
      addEventListener: vi.fn((_type: string, listener: () => void) => {
        listeners.add(listener);
      }),
      removeEventListener: vi.fn((_type: string, listener: () => void) => {
        listeners.delete(listener);
      }),
    };
    const media = mediaState as unknown as MediaQueryList;
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn(() => media);

    try {
      const view = renderSettings();
      await screen.findByText("Make it comfortable");
      await userEvent.click(screen.getByRole("button", { name: "System" }));

      await waitFor(() =>
        expect(document.documentElement.dataset.theme).toBe("light"),
      );
      expect((await getSettings(database)).theme).toBe("system");
      expect(localStorage.getItem("goldlist-theme")).toBe("system");

      mediaState.matches = true;
      for (const listener of listeners) {
        listener();
      }
      await waitFor(() =>
        expect(document.documentElement.dataset.theme).toBe("dark"),
      );

      view.unmount();
      expect(media.removeEventListener).toHaveBeenCalled();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it("changes and persists the example selection mode", async () => {
    renderSettings();
    await screen.findByText("Make it comfortable");

    const exampleGroup = screen.getByRole("group", {
      name: "Example selection",
    });
    const automatic = within(exampleGroup).getByRole("button", {
      name: "Automatic",
    });
    const manual = within(exampleGroup).getByRole("button", {
      name: "Manual",
    });
    expect(automatic).toHaveAttribute("aria-pressed", "true");
    expect(manual).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(manual);
    await waitFor(async () =>
      expect((await getSettings(database)).exampleSelectionMode).toBe("manual"),
    );
    await waitFor(() => expect(manual).toHaveAttribute("aria-pressed", "true"));
  });



  it("exports a snapshot with a downloadable JSON file", async () => {
    await createCard(database, {
      word: "curious",
      translation: "любопытный",
      examples: [],
    });
    renderSettings();
    await screen.findByText("Make it comfortable");

    await userEvent.click(screen.getByRole("button", { name: "Export data" }));

    expect(
      await screen.findByText(/Exported 1 settings, 1 cards, 0 examples, 0 attempts/),
    ).toBeInTheDocument();
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  });

  it("previews and cancels an import without changing data", async () => {
    renderSettings();
    await screen.findByText("Make it comfortable");

    await upload(makeSnapshot());
    expect(screen.getByText("Cards")).toBeInTheDocument();
    expect(screen.getByText("Attempts")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel import" }));

    expect(screen.queryByText("Ready to import")).not.toBeInTheDocument();
    expect(await database.cards.count()).toBe(0);
  });

  it("merges imported data", async () => {
    await database.settings.put({ ...DEFAULT_SETTINGS, onboardingCompleted: true });
    await createCard(database, {
      word: "existing",
      translation: "существующий",
      examples: [],
    });
    renderSettings();
    await screen.findByText("Make it comfortable");

    await upload(makeSnapshot());
    await userEvent.click(screen.getByRole("button", { name: "Merge data" }));

    expect(await screen.findByText(/Imported 0 settings, 1 cards, 1 examples, 1 attempts/)).toBeInTheDocument();
    expect(await database.cards.count()).toBe(2);
    expect(
      await database.cards.where("wordKey").equals("imported").first(),
    ).toBeDefined();
  });

  it("requires confirmation and downloads a backup before replacing data", async () => {
    await createCard(database, {
      word: "existing",
      translation: "существующий",
      examples: [],
    });
    renderSettings();
    await screen.findByText("Make it comfortable");
    await upload(makeSnapshot());

    await userEvent.click(screen.getByRole("button", { name: "Replace all data" }));
    expect(screen.getByRole("alertdialog", { name: "Replace all data?" })).toBeInTheDocument();
    expect(await database.cards.count()).toBe(1);

    await userEvent.click(
      screen.getByRole("button", { name: "Replace and download backup" }),
    );

    expect(await screen.findByText(/Imported 1 settings, 1 cards, 1 examples, 1 attempts/)).toBeInTheDocument();
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(await database.cards.count()).toBe(1);
    expect(
      await database.cards.where("wordKey").equals("imported").first(),
    ).toBeDefined();
  });

  it("does not replace data when the backup download fails", async () => {
    await createCard(database, {
      word: "existing",
      translation: "существующий",
      examples: [],
    });
    renderSettings();
    await screen.findByText("Make it comfortable");
    await upload(makeSnapshot());
    vi.mocked(URL.createObjectURL).mockImplementation(() => {
      throw new Error("download blocked");
    });

    await userEvent.click(screen.getByRole("button", { name: "Replace all data" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Replace and download backup" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("download blocked");
    expect(await database.cards.count()).toBe(1);
    expect(
      await database.cards.where("wordKey").equals("existing").first(),
    ).toBeDefined();
  });

  it("changes and persists the translation engine", async () => {
    renderSettings();
    await screen.findByText("Make it comfortable");
    await userEvent.click(screen.getByRole("button", { name: "LibreTranslate" }));

    await waitFor(async () =>
      expect((await getSettings(database)).translationEngine).toBe("libre"),
    );
    expect(
      await screen.findByText(/Submitted words are sent to/),
    ).toBeInTheDocument();
  });

  it("persists manual mode, hides local and remote controls, and keeps notebook data", async () => {
    const translation = makeTranslation();
    const configure = vi.spyOn(translation, "configure");
    const prepare = vi.spyOn(translation, "prepare");
    await createCard(database, {
      word: "curious",
      translation: "любопытный",
      examples: [],
    });
    renderSettings(translation);
    await screen.findByText("Make it comfortable");

    const engineGroup = screen.getByRole("group", {
      name: "Translation engine",
    });
    await userEvent.click(
      within(engineGroup).getByRole("button", { name: "Manual" }),
    );

    await waitFor(async () =>
      expect((await getSettings(database)).translationEngine).toBe("manual"),
    );
    expect(
      screen.getByText(/You enter each translation yourself/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Active model")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("LibreTranslate endpoint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete downloaded model" }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(configure).toHaveBeenCalledWith(
        expect.objectContaining({ engine: "manual" }),
      ),
    );
    expect(prepare).not.toHaveBeenCalled();
    expect(await database.cards.count()).toBe(1);
  });

  it("shows compatible models and disables incompatible ones", async () => {
    const { service } = settingsTranslation({ incompatibleWebgpu: true });
    renderSettings(service);
    await screen.findByText("Make it comfortable");

    expect(
      await screen.findByRole("radio", {
        name: /TranslateGemma 4B · WebGPU/,
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole("radio", { name: /TranslateGemma 4B · WebAssembly/ }),
    ).toBeEnabled();
    expect(screen.getAllByText(/WebGPU is not available/).length).toBeGreaterThan(0);
  });

  it("shows coverage and summary for the active model", async () => {
    renderSettings();
    await screen.findByText("Make it comfortable");

    await waitFor(() => expect(screen.getByText("Coverage")).toBeInTheDocument());
    expect(screen.getByText("Summary")).toBeInTheDocument();
    expect(
      screen.getAllByText(/Multilingual · tested English → Russian/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(
        /Large multilingual chat model with the highest translation quality/,
      ).length,
    ).toBeGreaterThan(0);
  });

  it("deletes cached model files without touching notebook data", async () => {
    const { service, deleteModelCache } = settingsTranslation();
    await createCard(database, {
      word: "curious",
      translation: "любопытный",
      examples: [],
    });
    renderSettings(service);
    await screen.findByText("Make it comfortable");
    await screen.findByText("Downloaded");

    await userEvent.click(
      screen.getByRole("button", { name: "Delete downloaded model" }),
    );

    expect(deleteModelCache).toHaveBeenCalledWith("translategemma-4b-q4f16-webgpu");
    expect(
      await screen.findByText(/Notebook data was not changed/),
    ).toBeInTheDocument();
    expect(await database.cards.count()).toBe(1);
  });

  it("asks for consent before selecting an uncached model and keeps the old model on cancel", async () => {
    const { service, prepare } = settingsTranslation({
      uncached: ["translategemma-4b-q4-wasm"],
    });
    renderSettings(service);
    await screen.findByText("Make it comfortable");

    await userEvent.click(
      await screen.findByRole("radio", {
        name: /TranslateGemma 4B · WebAssembly/,
      }),
    );
    expect(
      await screen.findByRole("alertdialog", {
        name: "Download translation model?",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/about 2\.3 GB of storage/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel download" }));

    expect((await getSettings(database)).translationModelId).toBe(
      "translategemma-4b-q4f16-webgpu",
    );
    expect(prepare).not.toHaveBeenCalled();
  });

  it("downloads an uncached model after consent", async () => {
    const { service, prepare } = settingsTranslation({
      uncached: ["translategemma-4b-q4-wasm"],
    });
    renderSettings(service);
    await screen.findByText("Make it comfortable");

    await userEvent.click(
      await screen.findByRole("radio", {
        name: /TranslateGemma 4B · WebAssembly/,
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Download and use" }),
    );

    await waitFor(() =>
      expect(prepare).toHaveBeenCalledWith({
        modelId: "translategemma-4b-q4-wasm",
        consent: true,
      }),
    );
    expect((await getSettings(database)).translationModelId).toBe(
      "translategemma-4b-q4-wasm",
    );
  });

  it("saves a custom LibreTranslate endpoint and masks the session key", async () => {
    renderSettings();
    await screen.findByText("Make it comfortable");
    await userEvent.click(screen.getByRole("button", { name: "LibreTranslate" }));

    const endpoint = await screen.findByLabelText("LibreTranslate endpoint");
    await userEvent.clear(endpoint);
    await userEvent.type(endpoint, "https://translate.example/");
    await userEvent.click(screen.getByRole("button", { name: "Save endpoint" }));

    await waitFor(async () =>
      expect((await getSettings(database)).libreTranslateUrl).toBe(
        "https://translate.example",
      ),
    );

    const key = screen.getByLabelText("API key (optional)");
    await userEvent.type(key, "super-secret");
    await userEvent.click(
      screen.getByRole("button", { name: "Save key for session" }),
    );

    expect(key).toHaveValue("");
    expect(key).toHaveAttribute("placeholder", "Saved for this session");
    expect(document.body).not.toHaveTextContent("super-secret");
  });

  it("shows LibreTranslate connection failures", async () => {
    const { service } = settingsTranslation({
      connectionError: "LibreTranslate is unavailable right now.",
    });
    renderSettings(service);
    await screen.findByText("Make it comfortable");
    await userEvent.click(screen.getByRole("button", { name: "LibreTranslate" }));
    await screen.findByLabelText("LibreTranslate endpoint");
    await userEvent.click(screen.getByRole("button", { name: "Test connection" }));

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("LibreTranslate is unavailable right now.");
  });

  it("explains fallback backend selection", async () => {
    const { service } = settingsTranslation({
      incompatibleWebgpu: true,
      capabilities: { ...allCapabilities, webgpu: false, shaderF16: false },
    });
    renderSettings(service);
    await screen.findByText("Make it comfortable");

    expect(
      await screen.findByText(/Using TranslateGemma 4B · WebAssembly/),
    ).toBeInTheDocument();
  });

  it("does not expose forbidden settings", async () => {
    renderSettings();
    await screen.findByText("Make it comfortable");
    expect(screen.queryByText(/cutoff/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/freeze/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /language/i })).not.toBeInTheDocument();
  });
});
