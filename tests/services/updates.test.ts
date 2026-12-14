import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdateService, type BuildMetadata } from "@/services/updates";

function registration(waiting: ServiceWorker | null = null) {
  const listeners = new Map<string, Set<() => void>>();
  return {
    waiting,
    installing: null as ServiceWorker | null,
    update: vi.fn(async () => {}),
    addEventListener: vi.fn((type: string, listener: () => void) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    }),
    removeEventListener: vi.fn((type: string, listener: () => void) => {
      listeners.get(type)?.delete(listener);
    }),
    dispatch(type: string) {
      for (const listener of listeners.get(type) ?? []) {
        listener();
      }
    },
  };
}

function worker() {
  return {
    postMessage: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as ServiceWorker;
}

function serviceWorker(reg: ReturnType<typeof registration>) {
  const listeners = new Map<string, Set<() => void>>();
  return {
    controller: {} as ServiceWorker,
    getRegistration: vi.fn(async () => reg as unknown as ServiceWorkerRegistration),
    register: vi.fn(),
    addEventListener: vi.fn((type: string, listener: () => void) => {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    }),
    removeEventListener: vi.fn((type: string, listener: () => void) => {
      listeners.get(type)?.delete(listener);
    }),
    dispatch(type: string) {
      for (const listener of listeners.get(type) ?? []) {
        listener();
      }
    },
  };
}

function metadata(buildId = "test-build", version = "0.1.1"): BuildMetadata {
  return { buildId, version };
}

function response(data: BuildMetadata) {
  return {
    ok: true,
    status: 200,
    json: async () => data,
  } as Response;
}

function makeService({
  reg = registration(),
  sw = serviceWorker(reg),
  data = metadata(),
  online = true,
  fetcher = vi.fn(async () => response(data)),
  reload = vi.fn(),
  storage = window.sessionStorage,
}: {
  reg?: ReturnType<typeof registration>;
  sw?: ReturnType<typeof serviceWorker>;
  data?: BuildMetadata;
  online?: boolean;
  fetcher?: ReturnType<typeof vi.fn>;
  reload?: () => void;
  storage?: Storage;
} = {}) {
  let connected = online;
  const onlineListeners = new Set<() => void>();
  const service = new UpdateService({
    serviceWorker: sw as unknown as ServiceWorkerContainer,
    fetcher: fetcher as unknown as typeof fetch,
    isOnline: () => connected,
    addOnlineListener: (listener) => {
      onlineListeners.add(listener);
      return () => onlineListeners.delete(listener);
    },
    reload,
    storage,
    now: () => 1_000,
    intervalMs: 6 * 60 * 60 * 1000,
    baseUrl: "/",
  });
  return {
    service,
    reg,
    sw,
    fetcher,
    reload,
    setOnline(next: boolean) {
      connected = next;
    },
    goOnline() {
      connected = true;
      for (const listener of onlineListeners) {
        listener();
      }
    },
  };
}

async function flush() {
  await vi.advanceTimersByTimeAsync(0);
}

afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
});

describe("UpdateService", () => {
  it("checks at launch and resolves the current version", async () => {
    vi.useFakeTimers();
    const { service, fetcher } = makeService();
    service.start();
    await flush();

    expect(fetcher).toHaveBeenCalledWith(
      "/version.json?ts=1000",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(service.getState().status).toBe("up-to-date");
    expect(service.getState().currentBuildId).toBe("test-build");
    service.stop();
  });

  it("checks again every six hours", async () => {
    vi.useFakeTimers();
    const { service, fetcher } = makeService();
    service.start();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
    expect(fetcher).toHaveBeenCalledTimes(2);
    service.stop();
  });

  it("defers an offline launch and retries when connectivity returns", async () => {
    vi.useFakeTimers();
    const { service, fetcher, goOnline } = makeService({ online: false });
    service.start();
    await flush();
    expect(fetcher).not.toHaveBeenCalled();
    expect(service.getState().status).toBe("idle");

    goOnline();
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(service.getState().status).toBe("up-to-date");
    service.stop();
  });

  it("reports a waiting worker with the available version", async () => {
    const reg = registration(worker());
    const next = metadata("build-2", "0.2.0");
    const { service } = makeService({ reg, data: next });

    const state = await service.checkForUpdate();

    expect(state.status).toBe("available");
    expect(state.availableVersion).toBe("0.2.0");
    expect(state.availableBuildId).toBe("build-2");
  });

  it("reports a manual check failure", async () => {
    const reg = registration();
    const { service } = makeService({
      reg,
      fetcher: vi.fn(async () => {
        throw new Error("network down");
      }),
    });

    const state = await service.checkForUpdate({ manual: true });

    expect(state.status).toBe("error");
    expect(state.manual).toBe(true);
    expect(state.error).toBe("network down");
  });

  it("dismisses an available update for the session", async () => {
    const reg = registration(worker());
    const { service } = makeService({
      reg,
      data: metadata("build-2", "0.2.0"),
    });
    await service.checkForUpdate();

    service.dismiss();

    expect(service.getState().dismissed).toBe(true);
    expect(service.isDismissed("build-2")).toBe(true);

    const manual = await service.checkForUpdate({ manual: true });
    expect(manual.status).toBe("available");
    expect(manual.dismissed).toBe(false);
  });

  it("activates the waiting worker and reloads once", async () => {
    const waiting = worker();
    const reg = registration(waiting);
    const { service, sw, reload } = makeService({
      reg,
      data: metadata("build-2", "0.2.0"),
    });
    await service.checkForUpdate();

    expect(service.applyUpdate()).toBe(true);
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });

    sw.dispatch("controllerchange");
    sw.dispatch("controllerchange");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("keeps the current version when activation cannot start", async () => {
    const reg = registration();
    const { service } = makeService({ reg });

    expect(service.applyUpdate()).toBe(false);
    expect(service.getState().status).toBe("available");
    expect(service.getState().error).toMatch(/not ready/i);
  });
});
