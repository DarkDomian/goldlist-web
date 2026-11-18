import { useEffect, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useSettings } from "@/app/SettingsContext";
import { useServices } from "@/services/ServicesContext";
import type { ModelCompatibility } from "@/services/translation/capabilities";
import { modelDownloadLabel } from "@/services/translation/models";
import { TranslationStatusBar } from "@/ui/TranslationStatusBar";
import type { TranslationEngine } from "@/domain/types";

export default function OnboardingPage() {
  const { settings, updateSettings } = useSettings();
  const { translation } = useServices();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [engine, setEngine] = useState<TranslationEngine>(
    settings.translationEngine,
  );
  const [modelId, setModelId] = useState(settings.translationModelId);
  const [catalog, setCatalog] = useState<ModelCompatibility[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [preparationError, setPreparationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = useSyncExternalStore(
    translation.subscribeStatus,
    translation.getStatus,
  );

  const compatibleModels = catalog.filter((item) => item.compatible);
  const selectedModel =
    catalog.find((item) => item.model.id === modelId)?.model ??
    compatibleModels[0]?.model;
  const localAvailable = compatibleModels.length > 0;
  const setupReady = engine === "libre" || (engine === "local" && prepared);

  useEffect(() => {
    if (step !== 1 || !translation.getModelCatalog) {
      return;
    }

    let active = true;
    translation
      .getModelCatalog()
      .then((items) => {
        if (!active) {
          return;
        }
        setCatalog(items);
        setModelId((current) => {
          const compatible = items.filter((item) => item.compatible);
          if (compatible.some((item) => item.model.id === current)) {
            return current;
          }
          return (
            [...compatible].sort(
              (a, b) => b.model.quality - a.model.quality,
            )[0]?.model.id ?? current
          );
        });
      })
      .catch(() => {
        if (active) {
          setPreparationError(
            "Could not inspect this device's translation support. You can use LibreTranslate instead.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setCatalogLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [step, translation]);

  const prepare = async () => {
    if (!translation.prepare) {
      setPrepared(true);
      return;
    }

    setPreparing(true);
    setPrepared(false);
    setPreparationError(null);
    try {
      await translation.prepare({ modelId, consent: true });
      setPrepared(true);
    } catch (reason) {
      setPrepared(false);
      setPreparationError(
        reason instanceof Error
          ? reason.message
          : "The translation model could not be prepared.",
      );
    } finally {
      setPreparing(false);
    }
  };

  const cancelPreparation = () => {
    translation.cancelPreparation?.();
    setPreparing(false);
    setPrepared(false);
    setPreparationError(null);
  };

  const chooseEngine = (next: TranslationEngine) => {
    if (next === engine) {
      return;
    }
    if (preparing) {
      translation.cancelPreparation?.();
      setPreparing(false);
    }
    setPrepared(next === "libre");
    setPreparationError(null);
    setEngine(next);
  };

  const chooseModel = (next: string) => {
    if (preparing) {
      translation.cancelPreparation?.();
      setPreparing(false);
    }
    setPrepared(false);
    setPreparationError(null);
    setModelId(next);
  };

  const goBack = () => {
    if (preparing) {
      translation.cancelPreparation?.();
      setPreparing(false);
    }
    setPreparationError(null);
    setError(null);
    setStep((current) => Math.max(0, current - 1));
  };

  const finish = async () => {
    if (!setupReady) {
      setError("Finish preparing the translation setup before starting.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await updateSettings({
        onboardingCompleted: true,
        translationEngine: engine,
        translationModelId: modelId,
      });
      navigate("/today", { replace: true });
    } catch {
      setError("Could not save your setup. Please try again.");
      setSaving(false);
    }
  };

  return (
    <main className="onboarding">
      <div className="onboarding__panel">
        <div className="onboarding__brand">
          <span className="app-header__mark" aria-hidden="true" />
          <span>GoldList</span>
        </div>

        {step === 0 ? (
          <section aria-labelledby="onboarding-title">
            <p className="eyebrow">Welcome</p>
            <h1 id="onboarding-title">A quieter way to grow your English.</h1>
            <p className="lede">
              GoldList is a small notebook for words you meet in real life. Add a word, let it
              rest, then come back and try to recall it.
            </p>
            <ol className="method-list">
              <li>
                <strong>Add</strong> an English word. The Russian translation and examples are
                prepared for you.
              </li>
              <li>
                <strong>Rest</strong> for 14 calendar days. The card waits quietly in your
                archive.
              </li>
              <li>
                <strong>Distill</strong> by typing the Russian translation. Recall it and it is
                learned; miss it and it returns for another rest.
              </li>
              <li>
                <strong>Let go</strong> after the final stage. Words you do not need anymore stay
                in the archive, out of rotation.
              </li>
            </ol>
            <button
              type="button"
              className="button button--primary"
              onClick={() => {
                setCatalogLoading(true);
                setStep(1);
              }}
            >
              Continue
            </button>
          </section>
        ) : step === 1 ? (
          <section aria-labelledby="onboarding-title">
            <p className="eyebrow">Translation setup</p>
            <h1 id="onboarding-title">Choose how GoldList translates.</h1>
            <p className="lede">
              Local translation downloads a model once and keeps every word on this device.
              LibreTranslate sends each word to an online endpoint instead.
            </p>

            <div className="theme-toggle" role="group" aria-label="Translation engine">
              <button
                type="button"
                className={`theme-toggle__option${engine === "local" ? " theme-toggle__option--active" : ""}`}
                aria-pressed={engine === "local"}
                onClick={() => chooseEngine("local")}
                disabled={preparing}
              >
                Local model
              </button>
              <button
                type="button"
                className={`theme-toggle__option${engine === "libre" ? " theme-toggle__option--active" : ""}`}
                aria-pressed={engine === "libre"}
                onClick={() => chooseEngine("libre")}
                disabled={preparing}
              >
                LibreTranslate
              </button>
            </div>

            {engine === "local" ? (
              <div className="translation-setup">
                {catalogLoading ? (
                  <p className="hint" role="status">
                    Checking which local models this device can run…
                  </p>
                ) : catalog.length > 0 ? (
                  <fieldset className="model-list" disabled={preparing}>
                    <legend className="eyebrow">Local model</legend>
                    {catalog.map((item) => (
                      <label
                        key={item.model.id}
                        className={`model-option${item.compatible ? "" : " model-option--disabled"}`}
                      >
                        <input
                          type="radio"
                          name="onboarding-translation-model"
                          value={item.model.id}
                          checked={modelId === item.model.id}
                          onChange={() => chooseModel(item.model.id)}
                          disabled={!item.compatible || preparing}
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
                ) : null}

                {!catalogLoading && !localAvailable ? (
                  <p className="form-error" role="alert">
                    Local translation is not available on this device. Choose LibreTranslate to
                    continue.
                  </p>
                ) : null}

                {preparing || prepared || preparationError ? (
                  <TranslationStatusBar status={status} />
                ) : null}

                {preparationError ? (
                  <p className="form-error" role="alert">
                    {preparationError}
                  </p>
                ) : null}

                {localAvailable ? (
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
                        onClick={() => void prepare()}
                        disabled={!selectedModel}
                      >
                        {prepared ? "Prepare again" : "Download and prepare"}
                      </button>
                    )}
                  </div>
                ) : null}

                {prepared ? (
                  <p className="hint" role="status">
                    {selectedModel?.label ?? "The local model"} is ready. The first card can be
                    translated right away.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="translation-setup translation-setup--notice">
                <p>
                  Words you add will be sent to{" "}
                  <strong>{settings.libreTranslateUrl}</strong> for translation. No local model
                  will be downloaded.
                </p>
                <p className="hint">
                  You can change the endpoint or add a session API key later in Settings.
                </p>
              </div>
            )}

            <div className="button-row">
              <button
                type="button"
                className="button button--ghost"
                onClick={goBack}
                disabled={saving}
              >
                Back
              </button>
              <button
                type="button"
                className="button button--primary"
                onClick={() => setStep(2)}
                disabled={!setupReady || preparing}
              >
                Continue
              </button>
            </div>
          </section>
        ) : (
          <section aria-labelledby="onboarding-title">
            <p className="eyebrow">Your setup</p>
            <h1 id="onboarding-title">Everything is ready.</h1>
            <p className="lede">
              GoldList is set up for Russian speakers learning English. You can change the theme
              and translation engine later in Settings.
            </p>
            <dl className="setup-list">
              <div>
                <dt>Native language</dt>
                <dd>Russian</dd>
              </div>
              <div>
                <dt>Target language</dt>
                <dd>English</dd>
              </div>
              <div>
                <dt>Freeze between distillations</dt>
                <dd>14 calendar days</dd>
              </div>
              <div>
                <dt>Daily cutoff</dt>
                <dd>00:00 local time</dd>
              </div>
              <div>
                <dt>Theme</dt>
                <dd>
                  {settings.theme === "dark"
                    ? "Dark"
                    : settings.theme === "system"
                      ? "System"
                      : "Light"}
                </dd>
              </div>
              <div>
                <dt>Translation</dt>
                <dd>{engine === "libre" ? "LibreTranslate" : "Local"}</dd>
              </div>
            </dl>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="button-row">
              <button
                type="button"
                className="button button--ghost"
                onClick={goBack}
                disabled={saving}
              >
                Back
              </button>
              <button
                type="button"
                className="button button--primary"
                onClick={() => void finish()}
                disabled={saving || !setupReady}
              >
                {saving ? "Saving…" : "Start learning"}
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
