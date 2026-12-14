import {
  modelBackendLabel,
  modelCoverageLabel,
  modelDownloadLabel,
} from "@/services/translation/models";
import { TranslationStatusBar } from "@/ui/TranslationStatusBar";
import type {
  TranslationSetupState,
  TranslationSetupVariant,
} from "./useTranslationSetup";

const ENGINE_LABELS = {
  local: "Local model",
  libre: "LibreTranslate",
  manual: "Manual",
} as const;

export function TranslationSetup({
  setup,
  variant,
}: {
  setup: TranslationSetupState;
  variant: TranslationSetupVariant;
}) {
  const {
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
    pendingDownload,
    capabilitiesSummary,
    activeModel,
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
    setLibreUrlDraft,
    saveLibreUrl,
    setLibreKey,
    saveLibreKey,
    testConnection,
    requestPrepare,
    confirmDownload,
    cancelDownload,
    cancelPreparation,
    deleteModelCache,
  } = setup;

  const modelName = `translation-model-${variant}`;
  const selectedLabel =
    info?.model.label ??
    catalog.find((item) => item.model.id === modelId)?.model.label ??
    "The local model";
  const prepareLabel =
    variant === "onboarding"
      ? setup.preparedThisSession
        ? "Prepare again"
        : "Download and prepare"
      : info?.cache.cached || setup.preparedThisSession
        ? "Prepare again"
        : "Prepare model";

  return (
    <div className="translation-setup" data-variant={variant}>
      <div className="theme-toggle theme-toggle--three" role="group" aria-label="Translation engine">
        {(["local", "libre", "manual"] as const).map((option) => (
          <button
            key={option}
            type="button"
            className={`theme-toggle__option${engine === option ? " theme-toggle__option--active" : ""}`}
            aria-pressed={engine === option}
            onClick={() => void setEngine(option)}
            disabled={busy || preparing}
          >
            {ENGINE_LABELS[option]}
          </button>
        ))}
      </div>

      {engine === "manual" ? null : (
        <p className="hint">
          {engine === "local"
            ? "Local translation keeps every word on this device."
            : "LibreTranslate sends only the submitted word to the configured endpoint."}
        </p>
      )}

      {engine === "local" ? (
        <>
          {variant === "settings" ? (
            <>
              <dl className="settings-list">
                <div>
                  <dt>Active model</dt>
                  <dd>{activeModel?.label ?? "No compatible model"}</dd>
                </div>
                {activeModel ? (
                  <>
                    <div>
                      <dt>Coverage</dt>
                      <dd>{modelCoverageLabel(activeModel)}</dd>
                    </div>
                    <div>
                      <dt>Summary</dt>
                      <dd>{activeModel.summary}</dd>
                    </div>
                  </>
                ) : null}
                <div>
                  <dt>Backend</dt>
                  <dd>{activeModel ? backendLabel : "Unavailable"}</dd>
                </div>
                <div>
                  <dt>Cache</dt>
                  <dd>{cacheLabel}</dd>
                </div>
              </dl>
              {capabilitiesSummary ? (
                <p className="hint">{capabilitiesSummary}</p>
              ) : null}
              {fallbackReason ? (
                <p className="form-message" role="status">
                  {fallbackReason}
                </p>
              ) : null}
            </>
          ) : null}

          {catalogLoading ? (
            <p className="hint" role="status">
              Checking which local models this device can run…
            </p>
          ) : catalog.length > 0 ? (
            <fieldset className="model-list" disabled={busy || preparing}>
              <legend className="eyebrow">Local model</legend>
              {catalog.map((item) => (
                <label
                  key={item.model.id}
                  className={`model-option${item.compatible ? "" : " model-option--disabled"}`}
                >
                  <input
                    type="radio"
                    name={modelName}
                    value={item.model.id}
                    checked={modelId === item.model.id}
                    onChange={() => void setModel(item)}
                    disabled={!item.compatible || busy || preparing}
                  />
                  <span>
                    <strong>{item.model.label}</strong>
                    <span className="model-option__meta">
                      {modelCoverageLabel(item.model)} ·{" "}
                      {modelBackendLabel(item.model)} ·{" "}
                      {modelDownloadLabel(item.model)}
                      {item.compatible
                        ? " · compatible"
                        : ` · ${item.reason ?? "not compatible"}`}
                    </span>
                    <span className="model-option__summary">
                      {item.model.summary}
                    </span>
                    <span className="model-option__guidance">
                      {item.model.guidance}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {!catalogLoading && catalog.length > 0 && !catalog.some((item) => item.compatible) ? (
            <p className="form-error" role="alert">
              Local translation is not available on this device. Choose LibreTranslate or
              Manual to continue.
            </p>
          ) : null}

          {preparing ? <TranslationStatusBar status={status} /> : null}

          {catalog.length > 0 && catalog.some((item) => item.compatible) ? (
            <div className="button-row">
              {preparing ? (
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={cancelPreparation}
                >
                  Cancel download
                </button>
              ) : (
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => void requestPrepare()}
                  disabled={busy || !activeModel}
                >
                  {prepareLabel}
                </button>
              )}
              {variant === "settings" ? (
                <button
                  type="button"
                  className="button button--ghost button--small"
                  onClick={() => void deleteModelCache()}
                  disabled={busy || preparing || !info?.cache.cached}
                >
                  Delete downloaded model
                </button>
              ) : null}
            </div>
          ) : null}

          {variant === "onboarding" && ready ? (
            <p className="hint" role="status">
              {selectedLabel} is ready. The first card can be translated right away.
            </p>
          ) : null}
        </>
      ) : engine === "libre" ? (
        <>
          {variant === "settings" ? (
            <div className="libre-settings">
              <label className="field">
                <span>LibreTranslate endpoint</span>
                <input
                  value={libreUrlDraft ?? libreUrl}
                  onChange={(event) => setLibreUrlDraft(event.target.value)}
                  placeholder="https://libretranslate.com/translate"
                  disabled={busy}
                />
              </label>
              <div className="button-row">
                <button
                  type="button"
                  className="button button--ghost button--small"
                  onClick={() => void saveLibreUrl()}
                  disabled={busy}
                >
                  Save endpoint
                </button>
                <button
                  type="button"
                  className="button button--ghost button--small"
                  onClick={() => void testConnection()}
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
                  placeholder={libreKeySaved ? "Saved for this session" : "Not saved"}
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
                The key stays in this browser session, is never exported, and is cleared
                when the session ends. Public endpoints may rate-limit or log requests.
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
          ) : (
            <div className="translation-setup translation-setup--notice">
              <p>
                Words you add will be sent to <strong>{libreUrl}</strong> for
                translation. No local model will be downloaded.
              </p>
              <p className="hint">
                You can change the endpoint or add a session API key later in Settings.
              </p>
            </div>
          )}
          <p className="hint">Submitted words are sent to {libreUrl} for translation.</p>
        </>
      ) : (
        <div className="translation-setup translation-setup--notice">
          <p>
            You enter each translation yourself. No local model is loaded and no
            translation endpoint is called.
          </p>
          <p className="hint">
            You can switch to a local model or LibreTranslate at any time in Settings.
          </p>
        </div>
      )}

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
              onClick={cancelDownload}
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

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice && !(variant === "onboarding" && ready && notice.includes("ready")) ? (
        <p className="form-message" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
