import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LIBRE_TRANSLATE_URL } from "@/domain/types";
import {
  LibreTranslateError,
  LibreTranslateService,
} from "@/services/translation/libreTranslate";

const url = "https://translate.example";

afterEach(() => {
  vi.useRealTimers();
});

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("LibreTranslateService", () => {
  it("posts a translation and returns translatedText", async () => {
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        response({ translatedText: "любопытный" }),
    );
    const service = new LibreTranslateService({
      url,
      apiKey: "secret",
      fetchImpl,
    });

    await expect(service.translate("curious")).resolves.toBe("любопытный");
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://translate.example/translate",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          q: "curious",
          source: "auto",
          target: "ru",
          format: "text",
          api_key: "secret",
        }),
      }),
    );
    expect(service.getStatus().phase).toBe("ready");
  });

  it("does not duplicate a /translate suffix", async () => {
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        response({ translatedText: "ok" }),
    );
    const service = new LibreTranslateService({
      url: "https://translate.example/translate/",
      fetchImpl,
    });
    await service.translate("hello");
    expect(fetchImpl.mock.calls[0]![0]).toBe("https://translate.example/translate");
  });

  it("sends the documented default endpoint path exactly once", async () => {
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        response({ translatedText: "ok" }),
    );
    const service = new LibreTranslateService({
      url: DEFAULT_LIBRE_TRANSLATE_URL,
      fetchImpl,
    });
    await service.translate("hello");
    expect(DEFAULT_LIBRE_TRANSLATE_URL).toBe(
      "https://libretranslate.com/translate",
    );
    expect(fetchImpl.mock.calls[0]![0]).toBe(
      "https://libretranslate.com/translate",
    );
  });

  it("does not duplicate the default endpoint when stored with a trailing slash", async () => {
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        response({ translatedText: "ok" }),
    );
    const service = new LibreTranslateService({
      url: `${DEFAULT_LIBRE_TRANSLATE_URL}/`,
      fetchImpl,
    });
    await service.translate("hello");
    expect(fetchImpl.mock.calls[0]![0]).toBe(
      "https://libretranslate.com/translate",
    );
  });

  it("reports offline without making a request", async () => {
    const fetchImpl = vi.fn();
    const service = new LibreTranslateService({
      url,
      fetchImpl,
      online: () => false,
    });

    await expect(service.translate("curious")).rejects.toMatchObject({
      code: "offline",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(service.getStatus().phase).toBe("error");
  });

  it.each([
    [401, "auth"],
    [429, "rate-limit"],
    [500, "server"],
    [400, "unreachable"],
  ])("maps HTTP %s to %s", async (status, code) => {
    const service = new LibreTranslateService({
      url,
      fetchImpl: async () => response({}, status),
    });
    await expect(service.translate("curious")).rejects.toMatchObject({ code });
  });

  it("rejects unreadable or incomplete responses", async () => {
    const service = new LibreTranslateService({
      url,
      fetchImpl: async () => response({ translatedText: "" }),
    });
    await expect(service.translate("curious")).rejects.toMatchObject({
      code: "invalid-response",
    });
    expect(service.getStatus().phase).toBe("error");
  });

  it("maps network failures and malformed URLs", async () => {
    const network = new LibreTranslateService({
      url,
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    await expect(network.translate("curious")).rejects.toMatchObject({
      code: "unreachable",
    });

    const invalid = new LibreTranslateService({ url: "  " });
    await expect(invalid.translate("curious")).rejects.toBeInstanceOf(
      LibreTranslateError,
    );
    await expect(invalid.translate("curious")).rejects.toMatchObject({
      code: "invalid-config",
    });
  });

  it("times out slow requests", async () => {
    vi.useFakeTimers();
    const service = new LibreTranslateService({
      url,
      timeoutMs: 50,
      fetchImpl: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    });
    const promise = service.translate("curious");
    const assertion = expect(promise).rejects.toMatchObject({ code: "timeout" });
    await vi.advanceTimersByTimeAsync(60);
    await assertion;
  });

  it("tests a connection without changing translation state", async () => {
    const fetchImpl = vi.fn(async () => response({ translatedText: "ok" }));
    const service = new LibreTranslateService({ url, fetchImpl });
    await service.testConnection();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(service.getStatus().phase).toBe("queued");
  });

  it("uses a new address and API key after configure", async () => {
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        response({ translatedText: "ok" }),
    );
    const service = new LibreTranslateService({ url, fetchImpl });
    service.configure({
      engine: "libre",
      modelId: "ignored",
      libreUrl: "https://new.example",
    });
    service.setApiKey("new-key");
    await service.translate("hello");
    expect(fetchImpl.mock.calls[0]![0]).toBe("https://new.example/translate");
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toMatchObject({
      api_key: "new-key",
    });
  });
});
