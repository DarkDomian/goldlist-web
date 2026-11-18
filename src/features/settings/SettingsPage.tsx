import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useSettings } from "@/app/SettingsContext";
import {
  buildSnapshot,
  importSnapshot,
  parseSnapshotJson,
  previewSnapshot,
  type ImportMode,
  type Snapshot,
  type SnapshotCounts,
} from "@/data/portability";
import type { ExampleSelectionMode, Theme } from "@/domain/types";
import { useServices } from "@/services/ServicesContext";
import { downloadSnapshotFile } from "@/services/download";
import { capabilitySummary } from "@/services/translation/capabilityDetection";
import type { ModelCompatibility } from "@/services/translation/capabilities";
import { modelDownloadLabel } from "@/services/translation/models";
import { readLibreTranslateApiKey } from "@/services/translation/secrets";
import type { TranslationPreparationInfo } from "@/services/translation/types";
import { TranslationStatusBar } from "@/ui/TranslationStatusBar";
import { updateService, type UpdateService } from "@/services/updates";

const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

function countSummary(counts: SnapshotCounts): string {
  return `${counts.settings} settings, ${counts.cards} cards, ${counts.examples} examples, ${counts.attempts} attempts`;
}

export default function SettingsPage({
  updates = updateService,
}: {
  updates?: UpdateService;
} = {}) {
  const { settings, setTheme, updateSettings } = useSettings();
  const { database, translation } = useServices();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dataBusy, setDataBusy] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [dataStatus, setDataStatus] = useState<string | null>(null);
  const [pending, setPending] = useState<{
    snapshot: Snapshot;
    counts: SnapshotCounts;
    filename: string;
  } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [translationCatalog, setTranslationCatalog] = useState<ModelCompatibility[]>([]);
  const [translationInfo, setTranslationInfo] =
    useState<TranslationPreparationInfo | null>(null);
  const [translationCapabilities, setTranslationCapabilities] = useState<string | null>(
    null,
  );
  const [translationBusy, setTranslationBusy] = useState(false);
  const [preparingModel, setPreparingModel] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translationNotice, setTranslationNotice] = useState<string | null>(null);
  const [pendingDownload, setPendingDownload] = useState<{
    modelId: string;
    info: TranslationPreparationInfo;
  } | null>(null);
  const [libreUrlDraft, setLibreUrlDraft] = useState<string | null>(null);
  const libreUrl = libreUrlDraft ?? settings.libreTranslateUrl;
  const [libreKey, setLibreKey] = useState("");
  const [libreKeySaved, setLibreKeySaved] = useState(() =>
    Boolean(readLibreTranslateApiKey()),
  );
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const translationStatus = useSyncExternalStore(
    translation.subscribeStatus,
    translation.getStatus,
  );
  const updateState = useSyncExternalStore(updates.subscribe, updates.getState);

  const chooseTheme = async (theme: Theme) => {
    setSaving(true);
    setError(null);
    try {
      await setTheme(theme);
    } catch {
      setError("Could not save the theme.");
    } finally {
      setSaving(false);
    }
  };

  const refreshTranslation = useCallback(async () => {
    if (!translation.getModelCatalog) {
      return;
    }
    setTranslationBusy(true);
    try {
      const [catalog, capabilities] = await Promise.all([
        translation.getModelCatalog(),
        translation.getCapabilities?.(),
      ]);
      setTranslationCatalog(catalog);
      if (capabilities) {
        setTranslationCapabilities(capabilitySummary(capabilities));
      }
      if (translation.getPreparationInfo) {
        setTranslationInfo(
          await translation.getPreparationInfo(settings.translationModelId),
        );
      }
    } catch (reason) {
      setTranslationError(
        reason instanceof Error
          ? reason.message
          : "Could not inspect translation settings.",
      );
    } finally {
      setTranslationBusy(false);
    }
  }, [translation, settings.translationModelId]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void refreshTranslation();
      }
    });
    return () => {
      active = false;
    };
  }, [refreshTranslation]);

  const chooseTranslationEngine = async (engine: "local" | "libre") => {
    setSaving(true);
    setTranslationError(null);
    setTranslationNotice(null);
    try {
      await updateSettings({ translationEngine: engine });
    } catch {
      setTranslationError("Could not save the translation engine.");
    } finally {
      setSaving(false);
    }
  };

  const prepareModel = async (modelId: string, consent: boolean) => {
    setTranslationBusy(true);
    setPreparingModel(true);
    setTranslationError(null);
    setTranslationNotice(null);
    try {
      await translation.prepare?.({ modelId, consent });
      await refreshTranslation();
      setTranslationNotice("The translation model is ready.");
    } catch (reason) {
      setTranslationError(
        reason instanceof Error
          ? reason.message
          : "The translation model could not be prepared.",
      );
    } finally {
      setPreparingModel(false);
      setTranslationBusy(false);
    }
  };

  const prepareSelectedModel = () => {
    const modelId = translationInfo?.model.id ?? settings.translationModelId;
    if (!translationInfo || !translationInfo.cache.cached) {
      if (translationInfo) {
        setPendingDownload({ modelId, info: translationInfo });
      }
      return;
    }
    void prepareModel(modelId, true);
  };

  const chooseTranslationModel = async (item: ModelCompatibility) => {
    if (!item.compatible || item.model.id === settings.translationModelId) {
      return;
    }
    setTranslationError(null);
    setTranslationNotice(null);
    try {
      const cache = await translation.getCacheStatus?.(item.model.id);
      if (cache && !cache.cached) {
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
      await updateSettings({ translationModelId: item.model.id });
    } catch (reason) {
      setTranslationError(
        reason instanceof Error
          ? reason.message
          : "Could not check the model cache.",
      );
    }
  };

  const confirmDownload = async () => {
    if (!pendingDownload) {
      return;
    }
    const selection = pendingDownload;
    setPendingDownload(null);
    if (selection.modelId !== settings.translationModelId) {
      setSaving(true);
      try {
        await updateSettings({ translationModelId: selection.modelId });
        translation.configure?.({
          engine: settings.translationEngine,
          modelId: selection.modelId,
          libreUrl: settings.libreTranslateUrl,
        });
      } catch {
        setTranslationError("Could not save the translation model.");
        setSaving(false);
        return;
      } finally {
        setSaving(false);
      }
    }
    await prepareModel(selection.modelId, true);
  };

  const deleteModel = async () => {
    setTranslationBusy(true);
    setTranslationError(null);
    setTranslationNotice(null);
    try {
      await translation.deleteModelCache?.(settings.translationModelId);
      await refreshTranslation();
      setTranslationNotice(
        "Downloaded model files were removed. Notebook data was not changed.",
      );
    } catch (reason) {
      setTranslationError(
        reason instanceof Error
          ? reason.message
          : "Could not delete the downloaded model.",
      );
    } finally {
      setTranslationBusy(false);
    }
  };

  const saveLibreUrl = async () => {
    const trimmed = libreUrl.trim().replace(/\/+$/, "");
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Use an http or https address.");
      }
    } catch (reason) {
      setTranslationError(
        reason instanceof Error
          ? `Enter a valid endpoint URL. ${reason.message}`
          : "Enter a valid endpoint URL.",
      );
      return;
    }

    setSaving(true);
    setTranslationError(null);
    setTranslationNotice(null);
    try {
      await updateSettings({ libreTranslateUrl: trimmed });
      setLibreUrlDraft(null);
      setTranslationNotice("LibreTranslate endpoint saved.");
    } catch {
      setTranslationError("Could not save the LibreTranslate endpoint.");
    } finally {
      setSaving(false);
    }
  };

  const saveLibreKey = () => {
    const key = libreKey.trim();
    translation.setLibreTranslateApiKey?.(key);
    setLibreKey("");
    setLibreKeySaved(Boolean(key));
    setTranslationNotice(
      key ? "API key saved for this browser session." : "Session API key cleared.",
    );
  };

  const testLibreConnection = async () => {
    setConnectionBusy(true);
    setConnectionMessage(null);
    setConnectionError(null);
    try {
      await translation.testLibreTranslateConnection?.();
      setConnectionMessage("Connection works.");
    } catch (reason) {
      setConnectionError(
        reason instanceof Error
          ? reason.message
          : "Could not connect to LibreTranslate.",
      );
    } finally {
      setConnectionBusy(false);
    }
  };

  const chooseExampleMode = async (mode: ExampleSelectionMode) => {
    setSaving(true);
    setError(null);
    try {
      await updateSettings({ exampleSelectionMode: mode });
    } catch {
      setError("Could not save the example selection mode.");
    } finally {
      setSaving(false);
    }
  };



  const exportData = async () => {
    setDataBusy(true);
    setDataError(null);
    setDataStatus(null);
    try {
      const snapshot = await buildSnapshot(database);
      downloadSnapshotFile(snapshot);
      setDataStatus(`Exported ${countSummary(previewSnapshot(snapshot))}.`);
    } catch {
      setDataError("Could not export your data. Please try again.");
    } finally {
      setDataBusy(false);
    }
  };

  const selectImportFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setDataBusy(true);
    setDataError(null);
    setDataStatus(null);
    setPending(null);
    setConfirmReplace(false);
    try {
      const snapshot = parseSnapshotJson(await file.text());
      setPending({
        snapshot,
        counts: previewSnapshot(snapshot),
        filename: file.name,
      });
    } catch (reason) {
      setDataError(
        reason instanceof Error ? reason.message : "Could not read that file.",
      );
    } finally {
      setDataBusy(false);
    }
  };

  const applyImport = async (mode: ImportMode) => {
    if (!pending) {
      return;
    }
    setDataBusy(true);
    setDataError(null);
    setDataStatus(null);
    try {
      const result = await importSnapshot(database, pending.snapshot, mode, {
        beforeReplace:
          mode === "replace"
            ? async (backup) => downloadSnapshotFile(backup)
            : undefined,
      });
      setDataStatus(
        `Imported ${countSummary(result.imported)}. Skipped ${countSummary(result.skipped)}.`,
      );
      setPending(null);
      setConfirmReplace(false);
    } catch (reason) {
      setDataError(
        reason instanceof Error ? reason.message : "Could not import that file.",
      );
    } finally {
      setDataBusy(false);
    }
  };

  const activeModel = translationInfo?.model;
  const savedModel = translationCatalog.find(
    (item) => item.model.id === settings.translationModelId,
  );
  const cacheLabel = translationInfo
    ? translationInfo.cache.cached
      ? "Downloaded"
      : translationInfo.cache.unknown
        ? "Unknown"
        : "Not downloaded"
    : "Unavailable";
  const backendLabel =
    activeModel?.backend === "webgpu" ? "WebGPU" : "WebAssembly";
  const fallbackReason =
    savedModel && !savedModel.compatible && activeModel
      ? `${savedModel.reason ?? "The saved model is not compatible."} Using ${activeModel.label}.`
      : null;
  const updateStatus =
    updateState.status === "checking"
      ? "Checking for updates…"
      : updateState.status === "available"
        ? `Version ${updateState.availableVersion} is ready to install.`
        : updateState.status === "up-to-date"
          ? "You are running the latest version."
          : updateState.status === "error" && updateState.manual
            ? `Could not check for updates. ${updateState.error ?? ""}`.trim()
            : null;

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">Settings</p>
        <h1>Make it comfortable</h1>
        <p className="lede">A few quiet preferences. The language pair is fixed for now.</p>
      </header>

      <section className="settings-section" aria-labelledby="theme-heading">
        <h2 id="theme-heading">Theme</h2>
        <div className="theme-toggle theme-toggle--three" role="group" aria-label="Theme">
          {(["light", "dark", "system"] as const).map((theme) => (
            <button
              key={theme}
              type="button"
              className={`theme-toggle__option${settings.theme === theme ? " theme-toggle__option--active" : ""}`}
              aria-pressed={settings.theme === theme}
              onClick={() => void chooseTheme(theme)}
              disabled={saving}
            >
              {THEME_LABELS[theme]}
            </button>
          ))}
        </div>
        <p className="hint">
          System follows your device's light or dark preference and updates automatically.
        </p>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      <section className="settings-section" aria-labelledby="examples-heading">
        <h2 id="examples-heading">Example selection</h2>
        <div
          className="theme-toggle"
          role="group"
          aria-label="Example selection"
        >
          {(["auto", "manual"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`theme-toggle__option${settings.exampleSelectionMode === mode ? " theme-toggle__option--active" : ""}`}
              aria-pressed={settings.exampleSelectionMode === mode}
              onClick={() => void chooseExampleMode(mode)}
              disabled={saving}
            >
              {mode === "auto" ? "Automatic" : "Manual"}
            </button>
          ))}
        </div>
        <p className="hint">
          Automatic adds the first relevant examples. Manual lets you choose up to three
          from Tatoeba.
        </p>
      </section>

      <section className="settings-section" aria-labelledby="translation-heading">
        <h2 id="translation-heading">Translation</h2>
        <div className="theme-toggle" role="group" aria-label="Translation engine">
          {(["local", "libre"] as const).map((engine) => (
            <button
              key={engine}
              type="button"
              className={`theme-toggle__option${settings.translationEngine === engine ? " theme-toggle__option--active" : ""}`}
              aria-pressed={settings.translationEngine === engine}
              onClick={() => void chooseTranslationEngine(engine)}
              disabled={saving || preparingModel}
            >
              {engine === "local" ? "Local model" : "LibreTranslate"}
            </button>
          ))}
        </div>
        <p className="hint">
          Local translation keeps every word on this device. LibreTranslate sends only the
          submitted word to the configured endpoint.
        </p>

        {settings.translationEngine === "local" ? (
          <>
            <dl className="settings-list">
              <div>
                <dt>Active model</dt>
                <dd>{activeModel?.label ?? "No compatible model"}</dd>
              </div>
              <div>
                <dt>Backend</dt>
                <dd>{activeModel ? backendLabel : "Unavailable"}</dd>
              </div>
              <div>
                <dt>Cache</dt>
                <dd>{cacheLabel}</dd>
              </div>
            </dl>

            {translationCapabilities ? (
              <p className="hint">{translationCapabilities}</p>
            ) : null}
            {fallbackReason ? (
              <p className="form-message" role="status">
                {fallbackReason}
              </p>
            ) : null}

            {translationCatalog.length > 0 ? (
              <fieldset className="model-list" disabled={translationBusy || preparingModel}>
                <legend className="eyebrow">Local model</legend>
                {translationCatalog.map((item) => (
                  <label
                    key={item.model.id}
                    className={`model-option${item.compatible ? "" : " model-option--disabled"}`}
                  >
                    <input
                      type="radio"
                      name="settings-translation-model"
                      value={item.model.id}
                      checked={settings.translationModelId === item.model.id}
                      onChange={() => void chooseTranslationModel(item)}
                      disabled={!item.compatible || translationBusy || preparingModel}
                    />
                    <span>
                      <strong>{item.model.label}</strong>
                      <span className="model-option__meta">
                        {modelDownloadLabel(item.model)}
                        {item.compatible
                          ? " · compatible"
                          : ` · ${item.reason ?? "not compatible"}`}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="hint">Checking local model support…</p>
            )}

            {preparingModel ? (
              <TranslationStatusBar status={translationStatus} />
            ) : null}

            <div className="button-row">
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={prepareSelectedModel}
                disabled={
                  translationBusy ||
                  preparingModel ||
                  !translationInfo ||
                  !translationInfo.compatibility.compatible
                }
              >
                {translationInfo?.cache.cached ? "Prepare again" : "Prepare model"}
              </button>
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={() => void deleteModel()}
                disabled={
                  translationBusy ||
                  preparingModel ||
                  !translationInfo?.cache.cached
                }
              >
                Delete downloaded model
              </button>
            </div>

            {pendingDownload ? (
              <div
                className="import-confirm"
                role="alertdialog"
                aria-label="Download translation model?"
              >
                <p>
                  Download {pendingDownload.info.model.label}? It needs about{" "}
                  {modelDownloadLabel(pendingDownload.info.model)} of storage.
                </p>
                <div className="button-row">
                  <button
                    type="button"
                    className="button button--ghost button--small"
                    onClick={() => {
                      setPendingDownload(null);
                      setTranslationNotice(
                        "Download cancelled. The previous model stays selected.",
                      );
                    }}
                  >
                    Cancel download
                  </button>
                  <button
                    type="button"
                    className="button button--primary button--small"
                    onClick={() => void confirmDownload()}
                  >
                    Download and use
                  </button>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="translation-setup translation-setup--notice">
            <p>
              Submitted words are sent to <strong>{settings.libreTranslateUrl}</strong> for
              translation. No local model is used.
            </p>
          </div>
        )}

        {settings.translationEngine === "libre" ? (
          <div className="libre-settings">
            <label className="field">
              <span>LibreTranslate endpoint</span>
              <input
                value={libreUrl}
                onChange={(event) => setLibreUrlDraft(event.target.value)}
                placeholder="https://libretranslate.com"
                disabled={saving}
              />
            </label>
            <div className="button-row">
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={() => void saveLibreUrl()}
                disabled={saving}
              >
                Save endpoint
              </button>
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={() => void testLibreConnection()}
                disabled={connectionBusy}
              >
                {connectionBusy ? "Testing…" : "Test connection"}
              </button>
            </div>
            <label className="field">
              <span>API key (optional)</span>
              <input
                type="password"
                value={libreKey}
                onChange={(event) => setLibreKey(event.target.value)}
                placeholder={
                  libreKeySaved ? "Saved for this session" : "Not saved"
                }
                autoComplete="off"
              />
            </label>
            <div className="button-row">
              <button
                type="button"
                className="button button--ghost button--small"
                onClick={saveLibreKey}
              >
                Save key for session
              </button>
            </div>
            <p className="hint">
              The key stays in this browser session, is never exported, and is cleared when
              the session ends. Public endpoints may rate-limit or log requests.
            </p>
            {connectionMessage ? (
              <p className="form-message" role="status">
                {connectionMessage}
              </p>
            ) : null}
            {connectionError ? (
              <p className="form-error" role="alert">
                {connectionError}
              </p>
            ) : null}
          </div>
        ) : null}

        {translationError ? (
          <p className="form-error" role="alert">
            {translationError}
          </p>
        ) : null}
        {translationNotice ? (
          <p className="form-message" role="status">
            {translationNotice}
          </p>
        ) : null}
      </section>

      <section className="settings-section" aria-labelledby="data-heading">
        <h2 id="data-heading">Your data</h2>
        <p className="hint">
          Export a JSON snapshot of settings, cards, examples, and attempts. Tatoeba
          cache entries are not included.
        </p>
        <div className="button-row">
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={() => void exportData()}
            disabled={dataBusy}
          >
            Export data
          </button>
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={() => importInputRef.current?.click()}
            disabled={dataBusy}
          >
            Import data
          </button>
          <input
            ref={importInputRef}
            type="file"
            className="visually-hidden"
            aria-label="Import data file"
            tabIndex={-1}
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void selectImportFile(file);
            }}
          />
        </div>

        {pending ? (
          <div className="import-preview">
            <h3>Ready to import</h3>
            <p className="hint">{pending.filename}</p>
            <dl className="settings-list">
              <div>
                <dt>Settings</dt>
                <dd>{pending.counts.settings}</dd>
              </div>
              <div>
                <dt>Cards</dt>
                <dd>{pending.counts.cards}</dd>
              </div>
              <div>
                <dt>Examples</dt>
                <dd>{pending.counts.examples}</dd>
              </div>
              <div>
                <dt>Attempts</dt>
                <dd>{pending.counts.attempts}</dd>
              </div>
            </dl>
            {confirmReplace ? (
              <div
                className="import-confirm"
                role="alertdialog"
                aria-label="Replace all data?"
              >
                <p>
                  Replace removes your current data after downloading a backup. This
                  cannot be undone without the backup file.
                </p>
                <div className="button-row">
                  <button
                    type="button"
                    className="button button--ghost button--small"
                    onClick={() => setConfirmReplace(false)}
                    disabled={dataBusy}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="button button--primary button--small"
                    onClick={() => void applyImport("replace")}
                    disabled={dataBusy}
                  >
                    Replace and download backup
                  </button>
                </div>
              </div>
            ) : (
              <div className="button-row">
                <button
                  type="button"
                  className="button button--primary button--small"
                  onClick={() => void applyImport("merge")}
                  disabled={dataBusy}
                >
                  Merge data
                </button>
                <button
                  type="button"
                  className="button button--ghost button--small"
                  onClick={() => setConfirmReplace(true)}
                  disabled={dataBusy}
                >
                  Replace all data
                </button>
                <button
                  type="button"
                  className="button button--ghost button--small"
                  onClick={() => setPending(null)}
                  disabled={dataBusy}
                >
                  Cancel import
                </button>
              </div>
            )}
          </div>
        ) : null}

        {dataError ? (
          <p className="form-error" role="alert">
            {dataError}
          </p>
        ) : null}
        {dataStatus ? (
          <p className="form-message" role="status">
            {dataStatus}
          </p>
        ) : null}
      </section>

      <section className="settings-section" aria-labelledby="languages-heading">
        <h2 id="languages-heading">Languages</h2>
        <dl className="settings-list">
          <div>
            <dt>Native language</dt>
            <dd>Russian</dd>
          </div>
          <div>
            <dt>Target language</dt>
            <dd>English</dd>
          </div>
        </dl>
        <p className="hint">More language pairs are planned for a future version.</p>
      </section>

      <section className="settings-section" aria-labelledby="about-heading">
        <h2 id="about-heading">About</h2>
        <dl className="settings-list">
          <div>
            <dt>App version</dt>
            <dd>{__APP_VERSION__}</dd>
          </div>
          {updateState.status === "available" ? (
            <div>
              <dt>Available version</dt>
              <dd>{updateState.availableVersion}</dd>
            </div>
          ) : null}
        </dl>
        {updateStatus ? (
          <p
            className={
              updateState.status === "error" ? "form-error" : "hint"
            }
            role={updateState.status === "error" ? "alert" : "status"}
          >
            {updateStatus}
          </p>
        ) : null}
        {updateState.status === "available" && updateState.error ? (
          <p className="form-error" role="alert">
            {updateState.error}
          </p>
        ) : null}
        <div className="button-row">
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={() => void updates.checkForUpdate({ manual: true })}
            disabled={updateState.status === "checking"}
          >
            Check for updates
          </button>
          {updateState.status === "available" ? (
            <button
              type="button"
              className="button button--small button--primary"
              onClick={() => {
                updates.applyUpdate();
              }}
            >
              Update now
            </button>
          ) : null}
        </div>
        <p className="hint">Your words stay in this browser. No account, no server.</p>
      </section>
    </div>
  );
}
