import { pipeline } from "@huggingface/transformers";
import { configureOnnxRuntime } from "./onnxRuntime";
import type {
  TranslationRequest,
  TranslationResponse,
  TranslationStatus,
} from "./types";
import type { GeneratorLike } from "./workerCore";
import {
  loadTranslationModel,
  translateWithGenerator,
  translateWithTranslator,
  type RawTranslationProgress,
} from "./workerCore";
import type { TranslationLoadAttempt } from "./models";

type WorkerScope = {
  onmessage: ((event: MessageEvent<TranslationRequest>) => void) | null;
  postMessage: (message: TranslationResponse) => void;
};

configureOnnxRuntime();

const scope = self as unknown as WorkerScope;
let generatorPromise: Promise<{
  generator: GeneratorLike;
  attempt: TranslationLoadAttempt;
}> | undefined;
let generatorKey: string | undefined;
const cancelled = new Set<string>();

function post(message: TranslationResponse): void {
  scope.postMessage(message);
}

function postStatus(status: TranslationStatus): void {
  post({ type: "status", ...status });
}

function attemptKey(modelId: string, attempts: readonly TranslationLoadAttempt[]): string {
  return JSON.stringify({ modelId, attempts });
}

async function getGenerator(
  modelId: string,
  attempts: readonly TranslationLoadAttempt[],
  requestId?: string,
): Promise<{ generator: GeneratorLike; attempt: TranslationLoadAttempt }> {
  const key = attemptKey(modelId, attempts);
  if (generatorPromise && generatorKey === key) {
    return generatorPromise;
  }

  if (generatorPromise) {
    generatorPromise = undefined;
    generatorKey = undefined;
  }

  postStatus({ phase: "queued" });
  const promise = loadTranslationModel({
    attempts,
    load: (attempt, onProgress) =>
      pipeline(attempt.task, attempt.modelId, {
        device: attempt.backend,
        dtype: attempt.dtype,
        progress_callback: onProgress as (progress: RawTranslationProgress) => void,
      }) as unknown as Promise<GeneratorLike>,
    onStatus: postStatus,
  }).then((loaded) => ({ generator: loaded.model, attempt: loaded.attempt }));

  generatorPromise = promise;
  generatorKey = key;

  try {
    const loaded = await promise;
    if (requestId && cancelled.has(requestId)) {
      cancelled.delete(requestId);
      generatorPromise = undefined;
      generatorKey = undefined;
      throw new Error("Model preparation was cancelled.");
    }
    return loaded;
  } catch (error) {
    generatorPromise = undefined;
    generatorKey = undefined;
    throw error;
  }
}

scope.onmessage = async (event) => {
  const message = event.data;

  if (message.type === "cancel") {
    if (message.id) {
      cancelled.add(message.id);
      post({ type: "cancelled", id: message.id });
    }
    return;
  }

  try {
    const loaded = await getGenerator(
      message.modelId,
      message.attempts,
      message.type === "prepare" ? message.id : undefined,
    );

    if (message.type === "prepare") {
      post({ type: "prepared", id: message.id, attempt: loaded.attempt });
      return;
    }

    postStatus({ phase: "translating" });
    const translation =
      loaded.attempt.task === "translation"
        ? await translateWithTranslator(loaded.generator, message.text)
        : await translateWithGenerator(loaded.generator, message.text);
    post({ type: "result", id: message.id, translation });
  } catch (error) {
    post({
      type: "error",
      id: message.id,
      message: error instanceof Error ? error.message : "Translation failed",
    });
  }
};
