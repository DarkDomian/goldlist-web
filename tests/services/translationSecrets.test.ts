import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/domain/types";
import {
  clearLibreTranslateApiKey,
  readLibreTranslateApiKey,
  writeLibreTranslateApiKey,
} from "@/services/translation/secrets";

beforeEach(() => {
  sessionStorage.clear();
});

describe("translation secrets", () => {
  it("stores and clears the LibreTranslate API key for the session", () => {
    writeLibreTranslateApiKey("  secret-key  ");
    expect(readLibreTranslateApiKey()).toBe("secret-key");
    expect(sessionStorage.getItem("goldlist-libre-api-key")).toBe("secret-key");

    writeLibreTranslateApiKey("   ");
    expect(readLibreTranslateApiKey()).toBe("");

    writeLibreTranslateApiKey("another-key");
    clearLibreTranslateApiKey();
    expect(readLibreTranslateApiKey()).toBe("");
  });

  it("keeps the key out of settings", () => {
    writeLibreTranslateApiKey("secret-key");
    expect(DEFAULT_SETTINGS).not.toHaveProperty("libreTranslateApiKey");
    expect(JSON.stringify(DEFAULT_SETTINGS)).not.toContain("secret-key");
  });
});
