import type {
  TranslationConfigureOptions,
  TranslationProgress,
  TranslationService,
  TranslationStatus,
} from "./types";

export type LibreTranslateErrorCode =
  | "offline"
  | "invalid-config"
  | "unreachable"
  | "auth"
  | "rate-limit"
  | "server"
  | "invalid-response"
  | "timeout"
  | "cancelled";

export class LibreTranslateError extends Error {
  constructor(
    message: string,
    readonly code: LibreTranslateErrorCode,
  ) {
    super(message);
    this.name = "LibreTranslateError";
  }
}

export interface LibreTranslateOptions {
  url: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  online?: () => boolean;
}

function normalizeUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new LibreTranslateError(
      "Enter a LibreTranslate address.",
      "invalid-config",
    );
  }
  return /\/translate$/i.test(trimmed) ? trimmed : `${trimmed}/translate`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export class LibreTranslateService implements TranslationService {
  private status: TranslationStatus = { phase: "queued" };
  private readonly listeners = new Set<(status: TranslationStatus) => void>();
  private abortController: AbortController | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly online: () => boolean;

  constructor(private options: LibreTranslateOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.online = options.online ?? (() => navigator.onLine !== false);
  }

  configure(options: TranslationConfigureOptions): void {
    this.options = { ...this.options, url: options.libreUrl };
  }

  setApiKey(apiKey: string): void {
    this.options = { ...this.options, apiKey };
  }

  getStatus = (): TranslationStatus => this.status;

  subscribeStatus = (listener: (status: TranslationStatus) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setStatus(status: TranslationStatus): void {
    this.status = status;
    for (const listener of this.listeners) {
      listener(status);
    }
  }

  private async requestTranslation(
    text: string,
    timeoutMs = this.timeoutMs,
  ): Promise<string> {
    if (!this.online()) {
      throw new LibreTranslateError(
        "You are offline. Check your connection and try again.",
        "offline",
      );
    }

    const endpoint = normalizeUrl(this.options.url);
    const controller = new AbortController();
    this.abortController = controller;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await this.fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q: text,
          source: "auto",
          target: "ru",
          format: "text",
          ...(this.options.apiKey ? { api_key: this.options.apiKey } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new LibreTranslateError(
            "LibreTranslate rejected the API key.",
            "auth",
          );
        }
        if (response.status === 429) {
          throw new LibreTranslateError(
            "LibreTranslate is rate limiting requests. Try again later.",
            "rate-limit",
          );
        }
        if (response.status >= 500) {
          throw new LibreTranslateError(
            "LibreTranslate is unavailable right now.",
            "server",
          );
        }
        throw new LibreTranslateError(
          `LibreTranslate returned an error (${response.status}).`,
          "unreachable",
        );
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new LibreTranslateError(
          "LibreTranslate returned an unreadable response.",
          "invalid-response",
        );
      }

      if (
        !isRecord(payload) ||
        typeof payload.translatedText !== "string" ||
        !payload.translatedText.trim()
      ) {
        throw new LibreTranslateError(
          "LibreTranslate did not return a translation.",
          "invalid-response",
        );
      }

      return payload.translatedText;
    } catch (error) {
      if (error instanceof LibreTranslateError) {
        throw error;
      }
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new LibreTranslateError("LibreTranslate timed out.", "timeout");
      }
      throw new LibreTranslateError(
        "Could not reach LibreTranslate. Check the address and CORS settings.",
        "unreachable",
      );
    } finally {
      clearTimeout(timer);
      if (this.abortController === controller) {
        this.abortController = undefined;
      }
    }
  }

  async translate(
    text: string,
    onProgress?: (progress: TranslationProgress) => void,
  ): Promise<string> {
    const queued = { phase: "queued" as const };
    this.setStatus(queued);
    onProgress?.(queued);
    const translating = { phase: "translating" as const };
    this.setStatus(translating);
    onProgress?.(translating);

    try {
      const translation = await this.requestTranslation(text);
      this.setStatus({ phase: "ready" });
      return translation;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "LibreTranslate failed.";
      this.setStatus({ phase: "error", message });
      throw error;
    }
  }

  async testConnection(): Promise<void> {
    await this.requestTranslation("hello", 10_000);
  }

  dispose(): void {
    this.abortController?.abort();
    this.abortController = undefined;
    this.listeners.clear();
  }
}
