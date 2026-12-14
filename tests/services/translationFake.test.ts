import { describe, expect, it } from "vitest";
import { FakeTranslationService } from "@/services/translation/fake";
import {
  getTranslationModel,
  loadAttemptsFor,
  TRANSLATION_MODELS,
} from "@/services/translation/models";

describe("fake translation service catalog", () => {
  it("exposes the expanded catalog and pipeline attempts", async () => {
    const service = new FakeTranslationService();
    const catalog = await service.getModelCatalog!();

    expect(catalog.map((item) => item.model.id)).toEqual(
      TRANSLATION_MODELS.map((model) => model.id),
    );

    const opus = catalog.find(
      (item) => item.model.id === "opus-mt-en-ru-q8-wasm",
    );
    expect(opus?.attempts).toEqual(
      loadAttemptsFor(getTranslationModel("opus-mt-en-ru-q8-wasm")!),
    );
    expect(opus?.attempts[0]?.task).toBe("translation");
  });
});
