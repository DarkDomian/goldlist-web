type UpdateStatus = "idle" | "checking" | "available" | "up-to-date" | "error";

export interface BuildMetadata {
  version: string;
  buildId: string;
}

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  currentBuildId: string;
  availableVersion: string | null;
  availableBuildId: string | null;
  dismissed: boolean;
  manual: boolean;
  error: string | null;
  lastCheckedAt: number | null;
}

interface UpdateEnvironment {
  serviceWorker: ServiceWorkerContainer | null;
  fetcher: typeof fetch;
  isOnline: () => boolean;
  addOnlineListener: (listener: () => void) => () => void;
  reload: () => void;
  storage: Storage | null;
  now: () => number;
  intervalMs: number;
  baseUrl: string;
}

type EnvironmentOverrides = Partial<UpdateEnvironment>;

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const ACTIVATION_TIMEOUT_MS = 15_000;

function defaultEnvironment(): UpdateEnvironment {
  const serviceWorker =
    typeof navigator !== "undefined" && "serviceWorker" in navigator
      ? navigator.serviceWorker
      : null;
  let storage: Storage | null;
  try {
    storage = typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    storage = null;
  }
  return {
    serviceWorker,
    fetcher: (...args) => fetch(...args),
    isOnline: () =>
      typeof navigator === "undefined" || navigator.onLine !== false,
    addOnlineListener: (listener) => {
      window.addEventListener("online", listener);
      return () => window.removeEventListener("online", listener);
    },
    reload: () => window.location.reload(),
    storage,
    now: () => Date.now(),
    intervalMs: CHECK_INTERVAL_MS,
    baseUrl: import.meta.env.BASE_URL,
  };
}

function readBuildMetadata(value: unknown): BuildMetadata {
  if (!value || typeof value !== "object") {
    throw new Error("The update metadata is invalid.");
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.version !== "string" ||
    typeof candidate.buildId !== "string" ||
    !candidate.version ||
    !candidate.buildId
  ) {
    throw new Error("The update metadata is invalid.");
  }
  return { version: candidate.version, buildId: candidate.buildId };
}

const DISMISS_PREFIX = "goldlist:update-dismissed:";

export class UpdateService {
  private readonly env: UpdateEnvironment;
  private state: UpdateState;
  private readonly listeners = new Set<() => void>();
  private started = false;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private removeOnlineListener: (() => void) | null = null;
  private registration: ServiceWorkerRegistration | null = null;
  private watchedRegistrations = new WeakSet<ServiceWorkerRegistration>();
  private waitingWorker: ServiceWorker | null = null;
  private activationTimer: ReturnType<typeof setTimeout> | null = null;
  private reloadPending = false;
  private removeControllerListener: (() => void) | null = null;

  constructor(overrides: EnvironmentOverrides = {}) {
    this.env = { ...defaultEnvironment(), ...overrides };
    this.state = {
      status: "idle",
      currentVersion: __APP_VERSION__,
      currentBuildId: __BUILD_ID__,
      availableVersion: null,
      availableBuildId: null,
      dismissed: false,
      manual: false,
      error: null,
      lastCheckedAt: null,
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): UpdateState => this.state;

  isDismissed = (buildId: string | null): boolean => {
    if (!buildId || !this.env.storage) {
      return false;
    }
    try {
      return this.env.storage.getItem(`${DISMISS_PREFIX}${buildId}`) === "1";
    } catch {
      return false;
    }
  };

  start = (): void => {
    if (this.started) {
      return;
    }
    this.started = true;
    this.removeOnlineListener = this.env.addOnlineListener(() => {
      void this.checkForUpdate();
    });
    this.intervalId = setInterval(() => {
      void this.checkForUpdate();
    }, this.env.intervalMs);
    if (this.env.isOnline()) {
      void this.checkForUpdate();
    }
  };

  stop = (): void => {
    this.started = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.removeOnlineListener?.();
    this.removeOnlineListener = null;
  };

  checkForUpdate = async ({
    manual = false,
  }: { manual?: boolean } = {}): Promise<UpdateState> => {
    if (!this.env.isOnline()) {
      if (manual) {
        this.patchState({
          status: "error",
          manual: true,
          error: "You're offline. Connect to the internet and try again.",
        });
      }
      return this.state;
    }

    this.patchState({
      status: "checking",
      manual,
      error: null,
    });

    try {
      const registration = await this.getRegistration();
      if (!registration) {
        throw new Error("Updates are not available in this browser.");
      }

      try {
        await registration.update();
      } catch {
        // A failed worker update is harmless; the metadata check decides.
      }

      let metadata: BuildMetadata | null = null;
      try {
        metadata = await this.fetchMetadata();
      } catch (reason) {
        if (!registration.waiting) {
          throw reason;
        }
      }

      if (registration.waiting && this.env.serviceWorker?.controller) {
        this.setAvailable(
          registration.waiting,
          metadata ?? {
            version: this.state.currentVersion,
            buildId: this.state.currentBuildId,
          },
          manual,
        );
        return this.state;
      }

      if (metadata && metadata.buildId !== this.state.currentBuildId) {
        const installed = await this.waitForInstalledUpdate(registration);
        if (installed && registration.waiting) {
          this.setAvailable(registration.waiting, metadata, manual);
          return this.state;
        }
      }

      this.waitingWorker = null;
      this.patchState({
        status: "up-to-date",
        availableVersion: null,
        availableBuildId: null,
        dismissed: false,
        manual,
        error: null,
        lastCheckedAt: this.env.now(),
      });
      return this.state;
    } catch (reason) {
      this.patchState({
        status: "error",
        manual,
        error:
          reason instanceof Error
            ? reason.message
            : "The update check could not complete.",
      });
      return this.state;
    }
  };

  applyUpdate = (): boolean => {
    const waiting =
      this.waitingWorker ?? this.registration?.waiting ?? null;
    if (!waiting || !this.env.serviceWorker) {
      this.patchState({
        status: "available",
        error: "The update is not ready to activate. Check again in a moment.",
      });
      return false;
    }

    this.reloadPending = true;
    const serviceWorker = this.env.serviceWorker;
    const onControllerChange = () => {
      if (!this.reloadPending) {
        return;
      }
      this.reloadPending = false;
      this.clearActivationTimer();
      this.removeControllerListener?.();
      this.removeControllerListener = null;
      try {
        this.env.reload();
      } catch {
        this.patchState({
          status: "available",
          error:
            "The update activated, but the page could not reload. Reload to finish.",
        });
      }
    };
    serviceWorker.addEventListener("controllerchange", onControllerChange);
    this.removeControllerListener = () => {
      serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };

    try {
      waiting.postMessage({ type: "SKIP_WAITING" });
    } catch {
      this.reloadPending = false;
      this.removeControllerListener();
      this.removeControllerListener = null;
      this.patchState({
        status: "available",
        error: "The update could not activate. Your current version is still running.",
      });
      return false;
    }

    this.clearActivationTimer();
    this.activationTimer = setTimeout(() => {
      this.activationTimer = null;
      if (!this.reloadPending) {
        return;
      }
      this.reloadPending = false;
      this.removeControllerListener?.();
      this.removeControllerListener = null;
      this.patchState({
        status: "available",
        error: "The update did not finish. Your current version is still running.",
      });
    }, ACTIVATION_TIMEOUT_MS);
    return true;
  };

  dismiss = (): void => {
    if (this.state.availableBuildId && this.env.storage) {
      try {
        this.env.storage.setItem(
          `${DISMISS_PREFIX}${this.state.availableBuildId}`,
          "1",
        );
      } catch {
        // Session storage can be unavailable in private browsing modes.
      }
    }
    this.patchState({ dismissed: true });
  };

  private getServiceWorker(): ServiceWorkerContainer | null {
    return this.env.serviceWorker;
  }

  private async getRegistration(): Promise<ServiceWorkerRegistration | null> {
    const serviceWorker = this.getServiceWorker();
    if (!serviceWorker) {
      return null;
    }
    let registration = await serviceWorker.getRegistration();
    if (!registration) {
      registration = await serviceWorker.register(`${this.env.baseUrl}sw.js`);
    }
    this.registration = registration;
    this.watchRegistration(registration);
    return registration;
  }

  private watchRegistration(registration: ServiceWorkerRegistration): void {
    if (this.watchedRegistrations.has(registration)) {
      return;
    }
    this.watchedRegistrations.add(registration);
    registration.addEventListener("updatefound", () => {
      const installing = registration.installing;
      installing?.addEventListener("statechange", () => {
        if (installing.state === "installed" && this.getServiceWorker()?.controller) {
          void this.checkForUpdate();
        }
      });
    });
    if (registration.waiting && this.getServiceWorker()?.controller) {
      this.waitingWorker = registration.waiting;
    }
  }

  private async fetchMetadata(): Promise<BuildMetadata> {
    const url = `${this.env.baseUrl}version.json?ts=${this.env.now()}`;
    const response = await this.env.fetcher(url, {
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`The update check failed (${response.status}).`);
    }
    return readBuildMetadata(await response.json());
  }

  private waitForInstalledUpdate(
    registration: ServiceWorkerRegistration,
  ): Promise<boolean> {
    if (!registration.installing) {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const installing = registration.installing;
      const finish = (installed: boolean) => {
        installing?.removeEventListener("statechange", onStateChange);
        clearTimeout(timer);
        resolve(installed);
      };
      const onStateChange = () => {
        if (installing?.state === "installed") {
          finish(true);
        } else if (installing?.state === "redundant") {
          finish(false);
        }
      };
      installing?.addEventListener("statechange", onStateChange);
      const timer = setTimeout(() => finish(false), 10_000);
    });
  }

  private setAvailable(
    waiting: ServiceWorker,
    metadata: BuildMetadata,
    manual: boolean,
  ): void {
    this.waitingWorker = waiting;
    this.patchState({
      status: "available",
      availableVersion: metadata.version,
      availableBuildId: metadata.buildId,
      dismissed: manual ? false : this.isDismissed(metadata.buildId),
      manual,
      error: null,
      lastCheckedAt: this.env.now(),
    });
  }

  private patchState(patch: Partial<UpdateState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private clearActivationTimer(): void {
    if (this.activationTimer) {
      clearTimeout(this.activationTimer);
      this.activationTimer = null;
    }
  }
}

export const updateService = new UpdateService();
