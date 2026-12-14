const LIBRE_API_KEY = "goldlist-libre-api-key";

function storage(): Storage | undefined {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

export function readLibreTranslateApiKey(): string {
  try {
    return storage()?.getItem(LIBRE_API_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeLibreTranslateApiKey(key: string): void {
  try {
    const target = storage();
    if (!target) {
      return;
    }
    const trimmed = key.trim();
    if (trimmed) {
      target.setItem(LIBRE_API_KEY, trimmed);
    } else {
      target.removeItem(LIBRE_API_KEY);
    }
  } catch {
    // The key remains usable for this page through the in-memory copy.
  }
}

export function clearLibreTranslateApiKey(): void {
  try {
    storage()?.removeItem(LIBRE_API_KEY);
  } catch {
    // Nothing else to clear.
  }
}
