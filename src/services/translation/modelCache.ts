import { TRANSLATION_CACHE_KEY, type TranslationModel } from "./models";

interface CacheLike {
  keys: () => Promise<readonly Request[]>;
  delete: (request: Request) => Promise<boolean>;
}

interface CacheStorageLike {
  open: (name: string) => Promise<CacheLike>;
  delete: (name: string) => Promise<boolean>;
}

interface StorageLike {
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
}

interface CacheEnvironment {
  caches?: CacheStorageLike;
  storage?: StorageLike;
}

export interface ModelCacheStatus {
  supported: boolean;
  cached: boolean;
  unknown: boolean;
  sizeBytes: number;
  usageBytes?: number;
  quotaBytes?: number;
  availableBytes?: number;
}

export interface ModelCacheDeleteResult {
  deleted: boolean;
  deletedEntries: number;
  fullCache: boolean;
  reason?: string;
}

function defaultEnvironment(): CacheEnvironment {
  return {
    caches:
      typeof caches === "undefined"
        ? undefined
        : (caches as unknown as CacheStorageLike),
    storage:
      typeof navigator === "undefined"
        ? undefined
        : (navigator.storage as StorageLike | undefined),
  };
}

function finite(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function requestUrl(request: Request): string {
  return typeof request === "object" && request !== null && "url" in request
    ? String(request.url)
    : String(request);
}

function matchesModel(request: Request, model: TranslationModel): boolean {
  return requestUrl(request).includes(model.modelId);
}

export async function getModelCacheStatus(
  model: TranslationModel,
  environment: CacheEnvironment = defaultEnvironment(),
): Promise<ModelCacheStatus> {
  let usageBytes: number | undefined;
  let quotaBytes: number | undefined;
  let availableBytes: number | undefined;

  try {
    const estimate = await environment.storage?.estimate?.();
    usageBytes = finite(estimate?.usage);
    quotaBytes = finite(estimate?.quota);
    if (usageBytes !== undefined && quotaBytes !== undefined) {
      availableBytes = Math.max(0, quotaBytes - usageBytes);
    }
  } catch {
    // Storage estimates are optional.
  }

  if (!environment.caches) {
    return {
      supported: false,
      cached: false,
      unknown: true,
      sizeBytes: model.sizeBytes,
      usageBytes,
      quotaBytes,
      availableBytes,
    };
  }

  try {
    const cache = await environment.caches.open(TRANSLATION_CACHE_KEY);
    const keys = await cache.keys();
    return {
      supported: true,
      cached: keys.some((request) => matchesModel(request, model)),
      unknown: false,
      sizeBytes: model.sizeBytes,
      usageBytes,
      quotaBytes,
      availableBytes,
    };
  } catch {
    return {
      supported: true,
      cached: false,
      unknown: true,
      sizeBytes: model.sizeBytes,
      usageBytes,
      quotaBytes,
      availableBytes,
    };
  }
}

export async function deleteModelCache(
  model: TranslationModel,
  environment: CacheEnvironment = defaultEnvironment(),
): Promise<ModelCacheDeleteResult> {
  if (!environment.caches) {
    return {
      deleted: false,
      deletedEntries: 0,
      fullCache: false,
      reason: "Cache Storage is not available.",
    };
  }

  try {
    const cache = await environment.caches.open(TRANSLATION_CACHE_KEY);
    let keys: readonly Request[];
    try {
      keys = await cache.keys();
    } catch {
      const deleted = await environment.caches.delete(TRANSLATION_CACHE_KEY);
      return {
        deleted,
        deletedEntries: 0,
        fullCache: true,
        reason: deleted
          ? "The model cache layout could not be inspected, so the translation cache was cleared."
          : "The translation cache could not be cleared.",
      };
    }

    const matching = keys.filter((request) => matchesModel(request, model));
    let deletedEntries = 0;
    for (const request of matching) {
      if (await cache.delete(request)) {
        deletedEntries += 1;
      }
    }
    return {
      deleted: true,
      deletedEntries,
      fullCache: false,
    };
  } catch {
    return {
      deleted: false,
      deletedEntries: 0,
      fullCache: false,
      reason: "The translation cache could not be cleared.",
    };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(0)} MB`;
  }
  return `${Math.round(bytes / 1_000)} KB`;
}
