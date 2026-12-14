import { afterEach, describe, expect, it, vi } from "vitest";
import { createCard } from "@/data/cardRepository";
import type { GoldlistDatabase } from "@/data/db";
import {
  deleteModelCache,
  formatBytes,
  getModelCacheStatus,
} from "@/services/translation/modelCache";
import { getTranslationModel, TRANSLATION_MODELS } from "@/services/translation/models";
import { makeTestDatabase } from "../helpers";

const model = TRANSLATION_MODELS[0]!;
let database: GoldlistDatabase | undefined;

afterEach(async () => {
  await database?.delete();
  database = undefined;
});

function fakeCaches({
  urls,
  keysThrow = false,
  deleteCache = vi.fn(async () => true),
}: {
  urls?: string[];
  keysThrow?: boolean;
  deleteCache?: () => Promise<boolean>;
}) {
  const entries = (urls ?? []).map((url) => new Request(url));
  const cacheDelete = vi.fn(async (request: Request) => {
    const index = entries.findIndex((entry) => entry.url === request.url);
    if (index >= 0) {
      entries.splice(index, 1);
      return true;
    }
    return false;
  });
  const cache = {
    keys: vi.fn(async () => {
      if (keysThrow) {
        throw new Error("opaque cache");
      }
      return entries;
    }),
    delete: cacheDelete,
  };
  return {
    caches: {
      open: vi.fn(async () => cache),
      delete: deleteCache,
    },
    entries,
    cacheDelete,
  };
}

describe("translation model cache", () => {
  it("reports cached models and storage usage", async () => {
    const fake = fakeCaches({
      urls: ["https://huggingface.co/onnx-community/translategemma-text-4b-it-ONNX/model.onnx"],
    });
    const status = await getModelCacheStatus(model, {
      caches: fake.caches,
      storage: { estimate: async () => ({ usage: 3_000, quota: 10_000 }) },
    });

    expect(status).toMatchObject({
      supported: true,
      cached: true,
      unknown: false,
      sizeBytes: model.sizeBytes,
      usageBytes: 3_000,
      quotaBytes: 10_000,
      availableBytes: 7_000,
    });
  });

  it("reports a missing model without deleting anything", async () => {
    const fake = fakeCaches({ urls: ["https://example.test/other"] });
    const status = await getModelCacheStatus(model, { caches: fake.caches });
    expect(status.cached).toBe(false);
    expect(fake.cacheDelete).not.toHaveBeenCalled();
  });

  it("deletes only entries for the selected model", async () => {
    const fake = fakeCaches({
      urls: [
        "https://huggingface.co/onnx-community/translategemma-text-4b-it-ONNX/model.onnx",
        "https://example.test/other",
      ],
    });
    const result = await deleteModelCache(model, { caches: fake.caches });

    expect(result).toMatchObject({ deleted: true, deletedEntries: 1, fullCache: false });
    expect(fake.entries.map((entry) => entry.url)).toEqual([
      "https://example.test/other",
    ]);
  });

  it("falls back to clearing the known cache when the layout cannot be inspected", async () => {
    const deleteCache = vi.fn(async () => true);
    const fake = fakeCaches({ keysThrow: true, deleteCache });

    const result = await deleteModelCache(model, { caches: fake.caches });
    expect(result).toMatchObject({ deleted: true, fullCache: true });
    expect(deleteCache).toHaveBeenCalledWith("transformers-cache");
  });

  it("reports unsupported Cache Storage without throwing", async () => {
    expect(await getModelCacheStatus(model, {})).toMatchObject({
      supported: false,
      cached: false,
      unknown: true,
    });
    expect((await deleteModelCache(model, {})).deleted).toBe(false);
  });

  it("keeps catalog models isolated by repository", async () => {
    const opus = getTranslationModel("opus-mt-en-ru-q8-wasm")!;
    const fake = fakeCaches({
      urls: [
        "https://huggingface.co/onnx-community/translategemma-text-4b-it-ONNX/model.onnx",
      ],
    });

    const status = await getModelCacheStatus(opus, { caches: fake.caches });
    expect(status.cached).toBe(false);

    fake.entries.push(
      new Request("https://huggingface.co/Xenova/opus-mt-en-ru/onnx/decoder_model_merged.onnx"),
    );
    expect((await getModelCacheStatus(opus, { caches: fake.caches })).cached).toBe(
      true,
    );
    expect((await getModelCacheStatus(model, { caches: fake.caches })).cached).toBe(
      true,
    );
  });

  it("never deletes notebook data", async () => {
    database = makeTestDatabase();
    await createCard(database, {
      word: "curious",
      translation: "любопытный",
      examples: [],
    });
    const fake = fakeCaches({
      urls: ["https://huggingface.co/onnx-community/translategemma-text-4b-it-ONNX/model.onnx"],
    });

    await deleteModelCache(model, { caches: fake.caches });

    expect(await database.cards.count()).toBe(1);
    expect(await database.settings.count()).toBe(0);
  });

  it("formats cache sizes", () => {
    expect(formatBytes(2_300_000_000)).toBe("2.3 GB");
    expect(formatBytes(50_000_000)).toBe("50 MB");
    expect(formatBytes(2_000)).toBe("2 KB");
  });
});
