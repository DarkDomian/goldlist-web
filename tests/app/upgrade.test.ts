import { afterEach, describe, expect, it, vi } from "vitest";
import { createCard, submitDistillation } from "@/data/cardRepository";
import {
  buildSnapshot,
  previewSnapshot,
} from "@/data/portability";
import { getSettings, updateSettings } from "@/data/settingsRepository";
import { UpdateService } from "@/services/updates";
import { makeServices } from "../helpers";

const databases: Array<ReturnType<typeof makeServices>["database"]> = [];

afterEach(async () => {
  sessionStorage.clear();
  while (databases.length > 0) {
    await databases.pop()!.delete();
  }
});

describe("installed app upgrade", () => {
  it("keeps notebook data and exported data available after activation", async () => {
    const { database } = makeServices();
    databases.push(database);
    await updateSettings(database, {
      theme: "dark",
      onboardingCompleted: true,
    });
    const card = await createCard(database, {
      word: "curious",
      translation: "любопытный",
      examples: [{ text: "A curious cat watched us.", source: "tatoeba" }],
    });
    await submitDistillation(
      database,
      card.id,
      "любопытный",
      new Date(2026, 2, 1),
    );

    const cacheStorage = {
      keys: vi.fn(async () => ["transformers-cache"]),
      delete: vi.fn(async () => true),
      open: vi.fn(),
      match: vi.fn(),
      has: vi.fn(),
    };
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: cacheStorage as unknown as CacheStorage,
    });

    const controlListeners = new Set<() => void>();
    const waiting = {
      postMessage: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as ServiceWorker;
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
    const service = new UpdateService({
      serviceWorker: serviceWorker as unknown as ServiceWorkerContainer,
      fetcher: vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ version: "0.2.0", buildId: "build-2" }),
      })) as unknown as typeof fetch,
      isOnline: () => true,
      addOnlineListener: () => () => {},
      reload: vi.fn(),
      storage: window.sessionStorage,
      now: () => 1,
      baseUrl: "/",
    });

    expect((await service.checkForUpdate()).status).toBe("available");
    expect(service.applyUpdate()).toBe(true);
    for (const listener of controlListeners) {
      listener();
    }

    expect(await database.cards.count()).toBe(1);
    expect(await database.examples.count()).toBe(1);
    expect(await database.attempts.count()).toBe(1);
    expect((await getSettings(database)).theme).toBe("dark");
    expect(await database.cards.get(card.id)).toBeDefined();

    const snapshot = await buildSnapshot(database);
    expect(previewSnapshot(snapshot)).toEqual({
      settings: 1,
      cards: 1,
      examples: 1,
      attempts: 1,
    });
    expect(snapshot.payload.cards[0]?.word).toBe("curious");
    expect(snapshot.payload.attempts[0]?.cardId).toBe(card.id);
    expect(cacheStorage.delete).not.toHaveBeenCalled();
  });
});
