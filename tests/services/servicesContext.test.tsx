import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TranslationManager } from "@/services/translation/manager";
import { makeServices, renderProviders } from "../helpers";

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
});
