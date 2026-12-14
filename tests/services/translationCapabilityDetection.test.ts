import { describe, expect, it, vi } from "vitest";
import {
  capabilitySummary,
  detectTranslationCapabilities,
} from "@/services/translation/capabilityDetection";

describe("translation capability detection", () => {
  it("detects WebGPU, FP16, memory, and storage", async () => {
    const capabilities = await detectTranslationCapabilities({
      gpu: {
        requestAdapter: vi.fn(async () => ({
          features: { has: (feature: string) => feature === "shader-f16" },
          limits: {
            maxBufferSize: 2_000_000_000,
            maxStorageBufferBindingSize: 1_000_000_000,
          },
        })),
      },
      deviceMemory: 8,
      storage: {
        estimate: async () => ({ usage: 1_000, quota: 10_000 }),
      },
    });

    expect(capabilities).toMatchObject({
      webgpu: true,
      shaderF16: true,
      deviceMemoryGb: 8,
      storageUsageBytes: 1_000,
      storageAvailableBytes: 9_000,
      gpuMaxBufferSize: 2_000_000_000,
      gpuMaxStorageBufferBindingSize: 1_000_000_000,
    });
    expect(capabilitySummary(capabilities)).toContain("WebGPU available");
  });

  it("handles missing and throwing browser APIs", async () => {
    const capabilities = await detectTranslationCapabilities({
      gpu: {
        requestAdapter: async () => {
          throw new Error("blocked");
        },
      },
      storage: {
        estimate: async () => {
          throw new Error("blocked");
        },
      },
    });

    expect(capabilities).toMatchObject({
      webgpu: false,
      shaderF16: false,
      deviceMemoryGb: undefined,
      storageAvailableBytes: undefined,
    });
    expect(() => capabilitySummary(capabilities)).not.toThrow();
  });

  it("treats a missing adapter as no WebGPU", async () => {
    const capabilities = await detectTranslationCapabilities({
      gpu: { requestAdapter: async () => null },
    });
    expect(capabilities.webgpu).toBe(false);
  });
});
