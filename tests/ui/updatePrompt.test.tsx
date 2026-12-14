import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { beginInteraction } from "@/app/interactionLock";
import { UpdateService } from "@/services/updates";
import { UpdatePrompt } from "@/ui/UpdatePrompt";

function waitingWorker() {
  return {
    postMessage: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as ServiceWorker;
}

async function availableService() {
  const controlListeners = new Set<() => void>();
  const waiting = waitingWorker();
  const registration = {
    waiting,
    installing: null,
    update: vi.fn(async () => {}),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const serviceWorker = {
    controller: {} as ServiceWorker,
    getRegistration: vi.fn(async () => registration),
    register: vi.fn(),
    addEventListener: vi.fn((type: string, listener: () => void) => {
      if (type === "controllerchange") {
        controlListeners.add(listener);
      }
    }),
    removeEventListener: vi.fn((type: string, listener: () => void) => {
      if (type === "controllerchange") {
        controlListeners.delete(listener);
      }
    }),
  };
  const reload = vi.fn();
  const service = new UpdateService({
    serviceWorker: serviceWorker as unknown as ServiceWorkerContainer,
    fetcher: vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ version: "0.2.0", buildId: "build-2" }),
    })) as unknown as typeof fetch,
    isOnline: () => true,
    addOnlineListener: () => () => {},
    reload,
    storage: window.sessionStorage,
    now: () => 1,
    baseUrl: "/",
  });
  await service.checkForUpdate();
  return {
    service,
    waiting,
    reload,
    activate() {
      for (const listener of controlListeners) {
        listener();
      }
    },
  };
}

describe("UpdatePrompt", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("shows current and available versions and activates once", async () => {
    const { service, waiting, reload, activate } = await availableService();
    render(<UpdatePrompt service={service} />);

    expect(screen.getByText(/Version 0.2.0 is ready/)).toBeInTheDocument();
    expect(screen.getByText(/You are on test-version/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Update now" }));

    expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    activate();
    activate();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("dismisses the prompt for the session with Later", async () => {
    const { service } = await availableService();
    render(<UpdatePrompt service={service} />);

    await userEvent.click(screen.getByRole("button", { name: "Later" }));

    expect(screen.queryByText(/Version 0.2.0 is ready/)).not.toBeInTheDocument();
    expect(service.getState().dismissed).toBe(true);
  });

  it("waits for an active interaction to finish", async () => {
    const { service } = await availableService();
    const release = beginInteraction();
    render(<UpdatePrompt service={service} />);

    expect(screen.queryByText(/Version 0.2.0 is ready/)).not.toBeInTheDocument();
    act(() => release());
    expect(
      await screen.findByText(/Version 0.2.0 is ready/),
    ).toBeInTheDocument();
  });
});
