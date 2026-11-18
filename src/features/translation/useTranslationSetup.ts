import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSettings } from "@/app/SettingsContext";
import type { TranslationEngine } from "@/domain/types";
import { normalizeLibreTranslateUrl } from "@/data/settingsRepository";
import { useServices } from "@/services/ServicesContext";
import { capabilitySummary } from "@/services/translation/capabilityDetection";
import type { ModelCompatibility } from "@/services/translation/capabilities";
import type { TranslationModel } from "@/services/translation/models";
import { readLibreTranslateApiKey } from "@/services/translation/secrets";
import type {
  TranslationPreparationInfo,
  TranslationStatus,
} from "@/services/translation/types";

export type TranslationSetupVariant = "onboarding" | "settings";

export interface TranslationSetupPatch {
  translationEngine: TranslationEngine;
  translationModelId: string;
  libreTranslateUrl: string;
}

export type TranslationSetupPersistence =
  | {
      mode: "immediate";
      save: (patch: TranslationSetupPatch) => Promise<unknown>;
    }
  | { mode: "deferred" };

export interface PendingModelDownload {
  modelId: string;
  info: TranslationPreparationInfo;
}

export interface TranslationSetupOptions {
  variant: TranslationSetupVariant;
  persistence: TranslationSetupPersistence;
}

export interface TranslationSetupState {
  variant: TranslationSetupVariant;
  engine: TranslationEngine;
  modelId: string;
  libreUrl: string;
  libreUrlDraft: string | null;
  libreKey: string;
  libreKeySaved: boolean;
  catalog: ModelCompatibility[];
  catalogLoading: boolean;
  busy: boolean;
  preparing: boolean;
  status: TranslationStatus;
  info: TranslationPreparationInfo | null;
  preparedThisSession: boolean;
  pendingDownload: PendingModelDownload | null;
  capabilitiesSummary: string | null;
  activeModel: TranslationModel | null;
  savedModel: ModelCompatibility | undefined;
  backendLabel: string;
  cacheLabel: string;
  fallbackReason: string | null;
  ready: boolean;
  error: string | null;
  notice: string | null;
  connectionBusy: boolean;
  connectionMessage: string | null;
  connectionError: string | null;
  setEngine: (engine: TranslationEngine) => Promise<void>;
  setModel: (item: ModelCompatibility) => Promise<void>;
  setLibreUrlDraft: (value: string) => void;
  saveLibreUrl: () => Promise<void>;
  setLibreKey: (value: string) => void;
  saveLibreKey: () => void;
  testConnection: () => Promise<void>;
  requestPrepare: () => Promise<void>;
  confirmDownload: () => Promise<void>;
  cancelDownload: () => void;
  cancelPreparation: () => void;
  deleteModelCache: () => Promise<void>;
  refresh: () => Promise<void>;
  clearError: () => void;
  clearNotice: () => void;
  commit: () => TranslationSetupPatch;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function errorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

function patchFor(
  engine: TranslationEngine,
  modelId: string,
  libreUrl: string,
): TranslationSetupPatch {
  return {
    translationEngine: engine,
    translationModelId: modelId,
    libreTranslateUrl: libreUrl,
  };
}

export function useTranslationSetup({
  variant,
  persistence,
}: TranslationSetupOptions): TranslationSetupState {
  const { settings } = useSettings();
  const { translation } = useServices();
  const persistenceRef = useRef(persistence);
  useEffect(() => {
    persistenceRef.current = persistence;
  }, [persistence]);

  const [engine, setEngineState] = useState<TranslationEngine>(
    settings.translationEngine,
  );
  const [modelId, setModelIdState] = useState(settings.translationModelId);
  const [libreUrl, setLibreUrlState] = useState(settings.libreTranslateUrl);
  const [libreUrlDraft, setLibreUrlDraftState] = useState<string | null>(null);
  const [libreKey, setLibreKeyState] = useState("");
  const [libreKeySaved, setLibreKeySaved] = useState(() =>
    Boolean(readLibreTranslateApiKey()),
  );
  const [catalog, setCatalog] = useState<ModelCompatibility[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(
    Boolean(translation.getModelCatalog),
  );
  const [capabilitiesSummary, setCapabilitiesSummary] = useState<string | null>(
    null,
  );
  const [info, setInfo] = useState<TranslationPreparationInfo | null>(null);
  const [preparedModel, setPreparedModel] = useState<string | null>(null);
  const [pendingDownload, setPendingDownload] =
    useState<PendingModelDownload | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const status = useSyncExternalStore(
    translation.subscribeStatus,
    translation.getStatus,
  );

  const refresh = useCallback(
    async (targetModelId: string = modelId) => {
      if (!translation.getModelCatalog) {
        setCatalogLoading(false);
        return;
      }
      setCatalogLoading(true);
      try {
        const [items, capabilities] = await Promise.all([
          translation.getModelCatalog(),
          translation.getCapabilities?.(),
        ]);
        setCatalog(items);
        setCapabilitiesSummary(
          capabilities ? capabilitySummary(capabilities) : null,
        );

        let chosen = targetModelId;
        const selected = items.find((item) => item.model.id === chosen);
        if (!selected?.compatible && variant === "onboarding") {
          chosen =
            [...items]
              .filter((item) => item.compatible)
              .sort((a, b) => b.model.quality - a.model.quality)[0]?.model.id ??
            chosen;
          if (chosen !== targetModelId) {
            setModelIdState(chosen);
          }
        }

        if (items.some((item) => item.compatible) && translation.getPreparationInfo) {
          try {
            setInfo(await translation.getPreparationInfo(chosen));
          } catch (reason) {
            setInfo(null);
            setError(
              errorMessage(reason, "Could not inspect the selected translation model."),
            );
          }
        } else {
          setInfo(null);
        }
      } catch (reason) {
        setCatalog([]);
        setInfo(null);
        setError(
          errorMessage(
            reason,
            "Could not inspect this device's translation support.",
          ),
        );
      } finally {
        setCatalogLoading(false);
      }
    },
    [modelId, translation, variant],
  );

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void refresh();
      }
    });
    return () => {
      active = false;
    };
    // Load the catalog once when the shared setup mounts; model changes refresh explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [translation]);

  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);
  const lastSettingsModel = useRef(settings.translationModelId);
  useEffect(() => {
    if (persistenceRef.current.mode !== "immediate") {
      return;
    }
    setEngineState(settings.translationEngine);
    setLibreUrlState(settings.libreTranslateUrl);
    const settingsModelChanged =
      settings.translationModelId !== lastSettingsModel.current;
    lastSettingsModel.current = settings.translationModelId;
    setModelIdState(settings.translationModelId);
    if (settingsModelChanged) {
      void refreshRef.current(settings.translationModelId);
    }
  }, [
    settings.libreTranslateUrl,
    settings.translationEngine,
    settings.translationModelId,
  ]);

  const persist = useCallback(async (patch: TranslationSetupPatch) => {
    const current = persistenceRef.current;
    if (current.mode === "immediate") {
      await current.save(patch);
    }
  }, []);

  const setEngine = useCallback(
    async (next: TranslationEngine) => {
      if (next === engine) {
        return;
      }
      if (preparing) {
        translation.cancelPreparation?.();
      }
      setPreparing(false);
      setPreparedModel(null);
      setPendingDownload(null);
      setError(null);
      setNotice(null);
      const previous = engine;
      setEngineState(next);
      setBusy(true);
      try {
        await persist(patchFor(next, modelId, libreUrl));
      } catch {
        setEngineState(previous);
        setError("Could not save the translation engine.");
      } finally {
        setBusy(false);
      }
    },
    [engine, libreUrl, modelId, persist, preparing, translation],
  );

  const setModel = useCallback(
    async (item: ModelCompatibility) => {
      if (!item.compatible || item.model.id === modelId) {
        return;
      }
      if (preparing) {
        translation.cancelPreparation?.();
        setPreparing(false);
      }
      setPreparedModel(null);
      setError(null);
      setNotice(null);

      try {
        const cache = await translation.getCacheStatus?.(item.model.id);
        if (variant === "settings" && cache && !cache.cached) {
          setPendingDownload({
            modelId: item.model.id,
            info: {
              model: item.model,
              compatibility: item,
              cache,
              needsDownload: true,
            },
          });
          return;
        }

        const previous = modelId;
        setModelIdState(item.model.id);
        setBusy(true);
        try {
          await persist(patchFor(engine, item.model.id, libreUrl));
        } catch {
          setModelIdState(previous);
          setError("Could not save the translation model.");
          return;
        } finally {
          setBusy(false);
        }
        await refresh(item.model.id);
      } catch (reason) {
        setError(errorMessage(reason, "Could not check the model cache."));
      }
    },
    [engine, libreUrl, modelId, persist, preparing, refresh, translation, variant],
  );

  const prepareModel = useCallback(
    async (targetModelId: string, consent: boolean) => {
      setPreparing(true);
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await translation.prepare?.({ modelId: targetModelId, consent });
        setPreparedModel(targetModelId);
        await refresh(targetModelId);
        setNotice("The translation model is ready.");
      } catch (reason) {
        setPreparedModel(null);
        setError(
          errorMessage(reason, "The translation model could not be prepared."),
        );
      } finally {
        setPreparing(false);
        setBusy(false);
      }
    },
    [refresh, translation],
  );

  const requestPrepare = useCallback(async () => {
    setError(null);
    setNotice(null);
    const targetModelId = info?.model.id ?? modelId;
    if (!translation.prepare) {
      setPreparedModel(targetModelId);
      setNotice("The translation model is ready.");
      return;
    }

    let targetInfo = info;
    if (!targetInfo || targetInfo.model.id !== targetModelId) {
      try {
        targetInfo =
          (await translation.getPreparationInfo?.(targetModelId)) ?? null;
      } catch (reason) {
        setError(
          errorMessage(reason, "The translation model could not be inspected."),
        );
        return;
      }
    }
    if (targetInfo?.needsDownload) {
      setPendingDownload({ modelId: targetModelId, info: targetInfo });
      return;
    }
    await prepareModel(targetModelId, true);
  }, [info, modelId, prepareModel, translation]);

  const confirmDownload = useCallback(async () => {
    if (!pendingDownload) {
      return;
    }
    const selection = pendingDownload;
    setPendingDownload(null);
    if (selection.modelId !== modelId) {
      const previous = modelId;
      setModelIdState(selection.modelId);
      try {
        await persist(patchFor(engine, selection.modelId, libreUrl));
      } catch {
        setModelIdState(previous);
        setError("Could not save the translation model.");
        return;
      }
    }
    await prepareModel(selection.modelId, true);
  }, [engine, libreUrl, modelId, pendingDownload, persist, prepareModel]);

  const cancelDownload = useCallback(() => {
    setPendingDownload(null);
    setNotice(
      variant === "settings"
        ? "Download cancelled. The previous model stays selected."
        : "Download cancelled. Choose a model or another translation mode.",
    );
  }, [variant]);

  const cancelPreparation = useCallback(() => {
    translation.cancelPreparation?.();
    setPreparing(false);
    setBusy(false);
    setPreparedModel(null);
    setNotice("Preparation cancelled.");
  }, [translation]);

  const deleteModelCache = useCallback(async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await translation.deleteModelCache?.(info?.model.id ?? modelId);
      setPreparedModel(null);
      await refresh();
      setNotice(
        "Downloaded model files were removed. Notebook data was not changed.",
      );
    } catch (reason) {
      setError(
        errorMessage(reason, "Could not delete the downloaded model."),
      );
    } finally {
      setBusy(false);
    }
  }, [info, modelId, refresh, translation]);

  const saveLibreUrl = useCallback(async () => {
    const value = libreUrlDraft ?? libreUrl;
    const trimmed = value.trim().replace(/\/+$/, "");
    if (!isHttpUrl(trimmed)) {
      setError("Enter a valid endpoint URL. Use an http or https address.");
      return;
    }

    const previous = libreUrl;
    setBusy(true);
    setError(null);
    setNotice(null);
    setLibreUrlState(trimmed);
    setLibreUrlDraftState(null);
    try {
      await persist(patchFor(engine, modelId, trimmed));
      setNotice("LibreTranslate endpoint saved.");
    } catch {
      setLibreUrlState(previous);
      setError("Could not save the LibreTranslate endpoint.");
    } finally {
      setBusy(false);
    }
  }, [engine, libreUrl, libreUrlDraft, modelId, persist]);

  const saveLibreKey = useCallback(() => {
    const key = libreKey.trim();
    translation.setLibreTranslateApiKey?.(key);
    setLibreKeyState("");
    setLibreKeySaved(Boolean(key));
    setNotice(
      key ? "API key saved for this browser session." : "Session API key cleared.",
    );
  }, [libreKey, translation]);

  const testConnection = useCallback(async () => {
    setConnectionBusy(true);
    setConnectionMessage(null);
    setConnectionError(null);
    try {
      await translation.testLibreTranslateConnection?.();
      setConnectionMessage("Connection works.");
    } catch (reason) {
      setConnectionError(
        errorMessage(reason, "Could not connect to LibreTranslate."),
      );
    } finally {
      setConnectionBusy(false);
    }
  }, [translation]);

  const clearError = useCallback(() => setError(null), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const activeModel = info?.model ?? null;
  const savedModel = catalog.find((item) => item.model.id === modelId);
  const compatibleModel = catalog.find(
    (item) => item.model.id === modelId && item.compatible,
  );
  const cacheReady =
    info?.model.id === modelId
      ? info.cache.cached
      : preparedModel === modelId;
  const localReady = Boolean(
    compatibleModel && (preparedModel === modelId || cacheReady),
  );
  const ready =
    engine === "manual"
      ? true
      : engine === "libre"
        ? isHttpUrl(libreUrl)
        : localReady;

  const backendLabel =
    activeModel?.backend === "webgpu" ? "WebGPU" : "WebAssembly";
  const cacheLabel = info
    ? info.cache.cached
      ? "Downloaded"
      : info.cache.unknown
        ? "Unknown"
        : "Not downloaded"
    : "Unavailable";
  const fallbackReason =
    savedModel && !savedModel.compatible && activeModel
      ? `${savedModel.reason ?? "The saved model is not compatible."} Using ${activeModel.label}.`
      : null;

  const commit = useCallback(
    () =>
      patchFor(engine, modelId, normalizeLibreTranslateUrl(libreUrl)),
    [engine, libreUrl, modelId],
  );

  return {
    variant,
    engine,
    modelId,
    libreUrl,
    libreUrlDraft,
    libreKey,
    libreKeySaved,
    catalog,
    catalogLoading,
    busy,
    preparing,
    status,
    info,
    preparedThisSession: preparedModel === modelId,
    pendingDownload,
    capabilitiesSummary,
    activeModel,
    savedModel,
    backendLabel,
    cacheLabel,
    fallbackReason,
    ready,
    error,
    notice,
    connectionBusy,
    connectionMessage,
    connectionError,
    setEngine,
    setModel,
    setLibreUrlDraft: setLibreUrlDraftState,
    saveLibreUrl,
    setLibreKey: setLibreKeyState,
    saveLibreKey,
    testConnection,
    requestPrepare,
    confirmDownload,
    cancelDownload,
    cancelPreparation,
    deleteModelCache,
    refresh: () => refresh(),
    clearError,
    clearNotice,
    commit,
  };
}
