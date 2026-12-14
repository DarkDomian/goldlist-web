import type { TranslationCapabilities } from "./capabilities";

interface GpuAdapterLike {
  features?: { has?: (feature: string) => boolean };
  limits?: Record<string, number>;
}

interface GpuLike {
  requestAdapter?: () => Promise<GpuAdapterLike | null>;
}

interface NavigatorLike {
  gpu?: GpuLike;
  deviceMemory?: number;
  storage?: {
    estimate?: () => Promise<{ usage?: number; quota?: number }>;
  };
}

const SIMD_MODULE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1,
  8, 0, 65, 0, 253, 15, 253, 98, 11,
]);

function hasWasm(): boolean {
  return typeof WebAssembly !== "undefined";
}

function hasWasmSimd(): boolean {
  if (!hasWasm()) {
    return false;
  }
  try {
    return WebAssembly.validate(SIMD_MODULE);
  } catch {
    return false;
  }
}

function hasWasmThreads(): boolean {
  return (
    typeof SharedArrayBuffer !== "undefined" &&
    (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true
  );
}

async function detectWebGpu(navigatorLike: NavigatorLike | undefined): Promise<{
  webgpu: boolean;
  shaderF16: boolean;
  gpuMaxBufferSize?: number;
  gpuMaxStorageBufferBindingSize?: number;
}> {
  const gpu = navigatorLike?.gpu;
  if (!gpu?.requestAdapter) {
    return { webgpu: false, shaderF16: false };
  }
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) {
      return { webgpu: false, shaderF16: false };
    }
    return {
      webgpu: true,
      shaderF16: adapter.features?.has?.("shader-f16") === true,
      gpuMaxBufferSize: finite(adapter.limits?.maxBufferSize),
      gpuMaxStorageBufferBindingSize: finite(
        adapter.limits?.maxStorageBufferBindingSize,
      ),
    };
  } catch {
    return { webgpu: false, shaderF16: false };
  }
}

async function detectStorage(
  navigatorLike: NavigatorLike | undefined,
): Promise<{ availableBytes?: number; usageBytes?: number }> {
  try {
    const estimate = await navigatorLike?.storage?.estimate?.();
    if (!estimate) {
      return {};
    }
    const usage = finite(estimate.usage);
    const quota = finite(estimate.quota);
    return {
      usageBytes: usage,
      availableBytes:
        usage !== undefined && quota !== undefined
          ? Math.max(0, quota - usage)
          : undefined,
    };
  } catch {
    return {};
  }
}

function finite(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export async function detectTranslationCapabilities(
  navigatorLike: NavigatorLike | undefined = typeof navigator === "undefined"
    ? undefined
    : (navigator as NavigatorLike),
): Promise<TranslationCapabilities> {
  const gpu = await detectWebGpu(navigatorLike);
  const storage = await detectStorage(navigatorLike);
  const deviceMemory = finite(navigatorLike?.deviceMemory);

  return {
    ...gpu,
    wasm: hasWasm(),
    wasmSimd: hasWasmSimd(),
    wasmThreads: hasWasmThreads(),
    deviceMemoryGb: deviceMemory,
    storageAvailableBytes: storage.availableBytes,
    storageUsageBytes: storage.usageBytes,
    cacheStorage: typeof caches !== "undefined",
  };
}

export function capabilitySummary(capabilities: TranslationCapabilities): string {
  const parts: string[] = [];
  parts.push(capabilities.webgpu ? "WebGPU available" : "WebGPU unavailable");
  if (capabilities.webgpu) {
    parts.push(capabilities.shaderF16 ? "FP16 supported" : "FP16 unavailable");
  }
  parts.push(capabilities.wasm ? "WebAssembly available" : "WebAssembly unavailable");
  if (capabilities.wasm) {
    parts.push(capabilities.wasmSimd ? "SIMD supported" : "SIMD unavailable");
  }
  if (capabilities.deviceMemoryGb !== undefined) {
    parts.push(`${capabilities.deviceMemoryGb} GB device memory`);
  } else {
    parts.push("Device memory unknown");
  }
  if (capabilities.storageAvailableBytes !== undefined) {
    const gb = capabilities.storageAvailableBytes / 1_000_000_000;
    parts.push(`${gb.toFixed(1)} GB available storage`);
  } else {
    parts.push("Storage estimate unavailable");
  }
  return parts.join(" · ");
}
