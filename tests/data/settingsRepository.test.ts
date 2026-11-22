import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GoldlistDatabase } from "@/data/db";
import {
  completeOnboarding,
  getSettings,
  normalizeLibreTranslateUrl,
  normalizeSettings,
  setTheme,
  updateSettings,
} from "@/data/settingsRepository";
import type { Settings } from "@/domain/types";
import { makeTestDatabase } from "../helpers";

let database: GoldlistDatabase;

beforeEach(() => {
  database = makeTestDatabase();
});

afterEach(async () => {
  await database.delete();
});

describe("settingsRepository", () => {
  it("creates and returns defaults on first read", async () => {
    const settings = await getSettings(database);
    expect(settings).toMatchObject({
      id: "app",
      nativeLanguage: "ru",
      targetLanguage: "en",
      cutoffTime: "00:00",
      freezeDays: 14,
      theme: "light",
      exampleSelectionMode: "auto",
      translationEngine: "local",
      translationModelId: "translategemma-4b-q4f16-webgpu",
      libreTranslateUrl: "https://libretranslate.com/translate",
      onboardingCompleted: false,
    });
    expect(await database.settings.get("app")).toEqual(settings);
  });

  it("normalizes the legacy official endpoint and preserves custom endpoints", () => {
    expect(normalizeLibreTranslateUrl("https://libretranslate.com")).toBe(
      "https://libretranslate.com/translate",
    );
    expect(normalizeLibreTranslateUrl("https://libretranslate.com/")).toBe(
      "https://libretranslate.com/translate",
    );
    expect(normalizeLibreTranslateUrl("https://libretranslate.com/translate")).toBe(
      "https://libretranslate.com/translate",
    );
    expect(normalizeLibreTranslateUrl("https://translate.example/")).toBe(
      "https://translate.example",
    );
    expect(normalizeLibreTranslateUrl("not a url")).toBe(
      "https://libretranslate.com/translate",
    );
  });

  it("updates settings and persists them", async () => {
    await updateSettings(database, { theme: "dark" });
    expect((await getSettings(database)).theme).toBe("dark");
  });

  it("completes onboarding", async () => {
    await completeOnboarding(database, "dark");
    const settings = await getSettings(database);
    expect(settings.onboardingCompleted).toBe(true);
    expect(settings.theme).toBe("dark");
  });

  it("persists the translation choice while completing onboarding", async () => {
    await completeOnboarding(database, "dark", {
      translationEngine: "libre",
      translationModelId: "translategemma-4b-q4-wasm",
      libreTranslateUrl: "https://translate.example.test",
    });
    const settings = await getSettings(database);
    expect(settings).toMatchObject({
      onboardingCompleted: true,
      theme: "dark",
      translationEngine: "libre",
      translationModelId: "translategemma-4b-q4-wasm",
      libreTranslateUrl: "https://translate.example.test",
    });
  });

  it("accepts and persists manual translation", async () => {
    await updateSettings(database, { translationEngine: "manual" });
    expect((await getSettings(database)).translationEngine).toBe("manual");
    expect(normalizeSettings({ translationEngine: "manual" }).translationEngine).toBe(
      "manual",
    );
  });

  it("persists manual translation while completing onboarding", async () => {
    await completeOnboarding(database, "light", {
      translationEngine: "manual",
    });
    expect((await getSettings(database)).translationEngine).toBe("manual");
    expect((await getSettings(database)).onboardingCompleted).toBe(true);
  });

  it("persists light, dark, and system themes", async () => {
    await setTheme(database, "system");
    expect((await database.settings.get("app"))?.theme).toBe("system");
    await setTheme(database, "light");
    expect((await database.settings.get("app"))?.theme).toBe("light");
    await setTheme(database, "dark");
    expect((await database.settings.get("app"))?.theme).toBe("dark");
  });

  it("persists the example selection mode", async () => {
    await updateSettings(database, { exampleSelectionMode: "manual" });
    expect((await getSettings(database)).exampleSelectionMode).toBe("manual");
  });

  it("fills missing fields on legacy records", async () => {
    await database.settings.put({
      id: "app",
      nativeLanguage: "ru",
      targetLanguage: "en",
      cutoffTime: "00:00",
      freezeDays: 14,
      theme: "system",
      onboardingCompleted: true,
    } as Settings);

    await expect(getSettings(database)).resolves.toMatchObject({
      theme: "system",
      exampleSelectionMode: "auto",
      translationEngine: "local",
      translationModelId: "translategemma-4b-q4f16-webgpu",
      libreTranslateUrl: "https://libretranslate.com/translate",
      onboardingCompleted: true,
    });
  });

  it("falls back for invalid stored values", async () => {
    await database.settings.put({
      ...normalizeSettings(),
      theme: "sepia",
      exampleSelectionMode: "sometimes",
      translationEngine: "carrier-pigeon",
      translationModelId: "  ",
      libreTranslateUrl: "not a url",
    } as unknown as Settings);

    await expect(getSettings(database)).resolves.toMatchObject({
      theme: "light",
      exampleSelectionMode: "auto",
      translationEngine: "local",
      translationModelId: "translategemma-4b-q4f16-webgpu",
      libreTranslateUrl: "https://libretranslate.com/translate",
    });
  });
});
