import type {
  TranslationConfigureOptions,
  TranslationPreparationOptions,
  TranslationProgress,
  TranslationRequest,
  TranslationResponse,
  TranslationService,
  TranslationStatus,
} from "./types";
import {
  DEFAULT_TRANSLATION_MODEL_ID,
} from "@/domain/types";
import {
  getTranslationModel,
  loadAttemptsFor,
  type TranslationLoadAttempt,
} from "./models";

export interface WorkerLike {
  postMessage(message: unknown): void;
  addEventListener(type: "message" | "error", listener: (event: Event) => void): void;
  removeEventListener?(type: "message" | "error", listener: (event: Event) => void): void;
  terminate?(): void;
}

type PendingTranslation = {
  kind: "translate";
  resolve: (translation: string) => void;
  reject: (error: Error) => void;
  onProgress?: (progress: TranslationProgress) => void;
  timer: ReturnType<typeof setTimeout>;
};

type PendingPreparation = {
  kind: "prepare";
  resolve: () => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

type Pending = PendingTranslation | PendingPreparation;

function createWorker(): WorkerLike {
  return new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  }) as unknown as WorkerLike;
}

function sameStatus(a: TranslationStatus, b: TranslationStatus): boolean {
  return (
    a.phase === b.phase && a.progress === b.progress && a.message === b.message
  );
}

function defaultConfig(): { modelId: string; attempts: TranslationLoadAttempt[] } {
  const model =
    getTranslationModel(DEFAULT_TRANSLATION_MODEL_ID) ??
    getTranslationModel("translategemma-4b-q4-wasm");
  if (!model) {
    throw new Error("No translation model is configured.");
  }
  return { modelId: model.id, attempts: loadAttemptsFor(model) };
}

export class LocalTranslationService implements TranslationService {
  private worker: WorkerLike | undefined;
  private readonly pending = new Map<string, Pending>();
  private readonly listeners = new Set<(status: TranslationStatus) => void>();
  private status: TranslationStatus = { phase: "queued" };
  private config = defaultConfig();
  private activeAttempt: TranslationLoadAttempt | undefined;
  private preparedKey: string | undefined;

  getStatus = (): TranslationStatus => this.status;

  subscribeStatus = (listener: (status: TranslationStatus) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getActiveAttempt = (): TranslationLoadAttempt | undefined => this.activeAttempt;

  configure(options: TranslationConfigureOptions): void {
    if (options.engine !== "local") {
      return;
    }
    const model = getTranslationModel(options.modelId);
    if (!model) {
      return;
    }
    const next = { modelId: model.id, attempts: loadAttemptsFor(model) };
    const nextKey = JSON.stringify(next);
    const currentKey = JSON.stringify(this.config);
    if (nextKey !== currentKey) {
      this.cancelPreparation();
      this.config = next;
    }
  }

  private setStatus(status: TranslationStatus): void {
    if (sameStatus(this.status, status)) {
      return;
    }
    this.status = status;
    for (const listener of this.listeners) {
      listener(status);
    }
  }

  private readonly onMessage = (event: Event) => {
    const message = (event as MessageEvent<TranslationResponse>).data;
    if (!message || typeof message !== "object") {
      return;
    }

    if (message.type === "status") {
      const status = {
        phase: message.phase,
        progress: message.progress,
        message: message.message,
      };
      this.setStatus(status);
      for (const request of this.pending.values()) {
        if (request.kind === "translate") {
          request.onProgress?.(status);
        }
      }
      return;
    }

    if (!("id" in message)) {
      return;
    }

    const request = this.pending.get(message.id);
    if (!request) {
      return;
    }

    clearTimeout(request.timer);
    this.pending.delete(message.id);

    if (message.type === "prepared") {
      this.activeAttempt = message.attempt;
      this.preparedKey = JSON.stringify(this.config);
      this.setStatus({ phase: "ready", progress: 100 });
      if (request.kind === "prepare") {
        request.resolve();
      } else {
        request.reject(new Error("Unexpected preparation response"));
      }
      return;
    }

    if (message.type === "cancelled") {
      this.setStatus({ phase: "queued" });
      request.reject(new Error("Model preparation was cancelled."));
      return;
    }

    if (message.type === "result" && request.kind === "translate") {
      request.resolve(message.translation);
      this.setStatus({
        phase: this.pending.size > 0 ? "translating" : "ready",
      });
      return;
    }

    const error = message.type === "error" ? message.message : "Translation failed";
    this.setStatus({ phase: "error", message: error });
    request.reject(new Error(error));
  };

  private readonly onError = () => {
    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.reject(new Error("The translation worker stopped unexpectedly"));
    }
    this.pending.clear();
    this.setStatus({
      phase: "error",
      message: "The translation worker stopped unexpectedly",
    });
    this.disposeWorker();
  };

  constructor(
    private readonly workerFactory: () => WorkerLike = createWorker,
    private readonly timeoutMs = 120_000,
    private readonly preparationTimeoutMs = 600_000,
  ) {}

  private ensureWorker(): WorkerLike {
    if (!this.worker) {
      this.worker = this.workerFactory();
      this.worker.addEventListener("message", this.onMessage);
      this.worker.addEventListener("error", this.onError);
    }
    return this.worker;
  }

  private requestId(prefix: string): string {
    return typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `${prefix}-${crypto.randomUUID()}`
      : `${prefix}-${Date.now()}-${Math.random()}`;
  }

  prepare(options: TranslationPreparationOptions = {}): Promise<void> {
    const model =
      getTranslationModel(options.modelId ?? this.config.modelId) ??
      getTranslationModel(this.config.modelId);
    if (model) {
      this.config = { modelId: model.id, attempts: loadAttemptsFor(model) };
    }
    const key = JSON.stringify(this.config);
    if (
      this.preparedKey === key &&
      this.status.phase === "ready" &&
      this.activeAttempt
    ) {
      return Promise.resolve();
    }

    this.setStatus({ phase: "queued" });
    const worker = this.ensureWorker();
    const id = this.requestId("prepare");

    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.setStatus({ phase: "error", message: "Model preparation timed out" });
        reject(new Error("Model preparation timed out"));
      }, this.preparationTimeoutMs);

      this.pending.set(id, { kind: "prepare", resolve, reject, timer });
      const message: TranslationRequest = {
        type: "prepare",
        id,
        modelId: this.config.modelId,
        attempts: this.config.attempts,
      };
      worker.postMessage(message);
    });
  }

  translate(
    text: string,
    onProgress?: (progress: TranslationProgress) => void,
  ): Promise<string> {
    if (this.status.phase !== "ready") {
      this.setStatus({ phase: "queued" });
    }
    const worker = this.ensureWorker();
    const id = this.requestId("translate");

    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        if (this.pending.size === 0) {
          this.setStatus({ phase: "error", message: "Translation timed out" });
        }
        reject(new Error("Translation timed out"));
      }, this.timeoutMs);

      this.pending.set(id, {
        kind: "translate",
        resolve,
        reject,
        onProgress,
        timer,
      });
      const message: TranslationRequest = {
        type: "translate",
        id,
        text,
        modelId: this.config.modelId,
        attempts: this.config.attempts,
      };
      worker.postMessage(message);
    });
  }

  cancelPreparation(): void {
    for (const [id, request] of this.pending) {
      clearTimeout(request.timer);
      if (request.kind === "prepare") {
        this.worker?.postMessage({ type: "cancel", id } satisfies TranslationRequest);
      }
      request.reject(new Error("Translation was cancelled"));
    }
    this.pending.clear();
    this.disposeWorker();
    this.preparedKey = undefined;
    this.activeAttempt = undefined;
    this.setStatus({ phase: "queued" });
  }

  private disposeWorker(): void {
    this.worker?.removeEventListener?.("message", this.onMessage);
    this.worker?.removeEventListener?.("error", this.onError);
    this.worker?.terminate?.();
    this.worker = undefined;
  }

  dispose(): void {
    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.reject(new Error("Translation was cancelled"));
    }
    this.pending.clear();
    this.listeners.clear();
    this.preparedKey = undefined;
    this.activeAttempt = undefined;
    this.disposeWorker();
  }
}
