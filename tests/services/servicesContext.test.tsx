import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { DEFAULT_SETTINGS } from "@/domain/types";
import { TranslationManager } from "@/services/translation/manager";
import {
  makeServices,
  makeTestDatabase,
  makeTranslation,
  renderProviders,
} from "../helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("default translation services", () => {
  it("does not create a worker while settings are applied", async () => {
    const WorkerSpy = vi.fn();
    vi.stubGlobal("Worker", WorkerSpy);
    const manager = new TranslationManager();
    const services = makeServices({ translation: manager });

    render(
      renderProviders({
        services,
        children: <div>settings ready</div>,
      }),
    );

    expect(await screen.findByText("settings ready")).toBeInTheDocument();
    expect(WorkerSpy).not.toHaveBeenCalled();
    manager.dispose();
  });

  it("configures the persisted manual engine without preparing a model", async () => {
    const database = makeTestDatabase();
    await database.settings.put({
      ...DEFAULT_SETTINGS,
      onboardingCompleted: true,
      translationEngine: "manual",
    });
    const configure = vi.fn();
    const prepare = vi.fn();
    const translation = { ...makeTranslation(), configure, prepare };

    render(
      renderProviders({
        services: makeServices({ database, translation }),
        children: <div>settings ready</div>,
      }),
    );

    expect(await screen.findByText("settings ready")).toBeInTheDocument();
    await waitFor(() =>
      expect(configure).toHaveBeenCalledWith(
        expect.objectContaining({ engine: "manual" }),
      ),
    );
    expect(prepare).not.toHaveBeenCalled();
    await database.delete();
  });
});
