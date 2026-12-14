import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OnboardingPage from "@/features/onboarding/OnboardingPage";
import type { GoldlistDatabase } from "@/data/db";
import { getSettings, updateSettings } from "@/data/settingsRepository";
import { loadAttemptsFor, TRANSLATION_MODELS } from "@/services/translation/models";
import type { TranslationService } from "@/services/translation/types";
import { makeServices, makeTranslation, renderProviders } from "../helpers";

let database: GoldlistDatabase;

beforeEach(() => {
  database = makeServices().database;
});

afterEach(async () => {
  await database.delete();
});

function renderOnboarding(translation?: TranslationService) {
  const services = makeServices({ database, translation });
  return render(
    renderProviders({
      services,
      initialEntries: ["/onboarding"],
      children: (
        <Routes>
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/today" element={<div>Today page</div>} />
        </Routes>
      ),
    }),
  );
}

async function finishLocalSetup() {
  await userEvent.click(screen.getByRole("button", { name: "Download and prepare" }));
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
}

describe("OnboardingPage", () => {
  it("explains the method and shows the fixed setup", async () => {
    renderOnboarding();

    expect(await screen.findByText("A quieter way to grow your English.")).toBeInTheDocument();
    expect(screen.getByText("Add", { selector: "strong" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Choose how GoldList translates.")).toBeInTheDocument();
    await finishLocalSetup();

    expect(screen.getByText("Russian")).toBeInTheDocument();
    expect(screen.getByText("English")).toBeInTheDocument();
    expect(screen.getByText("14 calendar days")).toBeInTheDocument();
    expect(screen.getByText("00:00 local time")).toBeInTheDocument();
    expect(screen.getByText("Light")).toBeInTheDocument();
    expect(screen.getByText("Local")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("shows the system theme preference", async () => {
    await updateSettings(database, { theme: "system" });
    renderOnboarding();
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await userEvent.click(screen.getByRole("button", { name: "LibreTranslate" }));
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("System")).toBeInTheDocument();
  });

  it("persists the local engine, model, and completion together", async () => {
    renderOnboarding();
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await finishLocalSetup();
    await userEvent.click(screen.getByRole("button", { name: "Start learning" }));

    expect(await screen.findByText("Today page")).toBeInTheDocument();
    const settings = await getSettings(database);
    expect(settings.onboardingCompleted).toBe(true);
    expect(settings.translationEngine).toBe("local");
    expect(settings.translationModelId).toBe("translategemma-4b-q4f16-webgpu");
  });

  it("persists LibreTranslate without preparing a local model", async () => {
    const translation = makeTranslation();
    const prepare = vi.spyOn(translation, "prepare"!);
    renderOnboarding(translation);
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await userEvent.click(screen.getByRole("button", { name: "LibreTranslate" }));

    expect(screen.getByText(/No local model will be downloaded/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("LibreTranslate")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Start learning" }));

    expect(await screen.findByText("Today page")).toBeInTheDocument();
    expect(prepare).not.toHaveBeenCalled();
    expect((await getSettings(database)).translationEngine).toBe("libre");
  });

  it("marks local translation unavailable and offers LibreTranslate", async () => {
    const base = makeTranslation();
    const translation: TranslationService = {
      ...base,
      getModelCatalog: async () =>
        TRANSLATION_MODELS.map((model) => ({
          model,
          compatible: false,
          reason: "This device cannot run it.",
          attempts: loadAttemptsFor(model),
        })),
    };
    renderOnboarding(translation);
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText(/Local translation is not available/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "LibreTranslate" }));
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("cancels preparation and allows switching to LibreTranslate", async () => {
    const base = makeTranslation();
    const cancel = vi.fn();
    const translation: TranslationService = {
      ...base,
      getPreparationInfo: async (modelId) => {
        const info = await base.getPreparationInfo!(modelId);
        return {
          ...info,
          cache: { ...info.cache, cached: false },
          needsDownload: true,
        };
      },
      prepare: () => new Promise<void>(() => undefined),
      cancelPreparation: cancel,
    };
    renderOnboarding(translation);
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await userEvent.click(screen.getByRole("button", { name: "Download and prepare" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Download and use" }),
    );

    expect(screen.getByText(/Preparing translation/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel download" }));
    expect(cancel).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "LibreTranslate" }));
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("shows a preparation failure and retries successfully", async () => {
    const base = makeTranslation();
    let cached = false;
    const prepare = vi.fn(async () => {
      if (prepare.mock.calls.length === 1) {
        throw new Error("Download failed.");
      }
      cached = true;
    });
    const translation: TranslationService = {
      ...base,
      getPreparationInfo: async (modelId) => {
        const info = await base.getPreparationInfo!(modelId);
        return {
          ...info,
          cache: { ...info.cache, cached },
          needsDownload: !cached,
        };
      },
      prepare,
    };
    renderOnboarding(translation);
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));

    await userEvent.click(screen.getByRole("button", { name: "Download and prepare" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Download and use" }),
    );
    expect(await screen.findByText("Download failed.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Download and prepare" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Download and use" }),
    );
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it("treats an already cached model as ready", async () => {
    renderOnboarding();
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));

    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Download and prepare" })).toBeEnabled();
  });

  it("persists manual mode without preparing a model", async () => {
    const translation = makeTranslation();
    const prepare = vi.spyOn(translation, "prepare"!);
    const translate = vi.spyOn(translation, "translate");
    renderOnboarding(translation);
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await userEvent.click(screen.getByRole("button", { name: "Manual" }));

    expect(
      screen.getByText(/You enter each translation yourself/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Manual")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Start learning" }));

    expect(await screen.findByText("Today page")).toBeInTheDocument();
    expect(prepare).not.toHaveBeenCalled();
    expect(translate).not.toHaveBeenCalled();
    expect((await getSettings(database)).translationEngine).toBe("manual");
  });

  it("can go back to the method explanation", async () => {
    renderOnboarding();
    await userEvent.click(await screen.findByRole("button", { name: "Continue" }));
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("A quieter way to grow your English.")).toBeInTheDocument();
  });
});
