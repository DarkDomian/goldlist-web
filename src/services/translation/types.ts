import type {
  ModelCompatibility,
  TranslationCapabilities,
} from "./capabilities";
import type {
  ModelCacheDeleteResult,
  ModelCacheStatus,
} from "./modelCache";
import type {
  TranslationLoadAttempt,
  TranslationModel,
} from "./models";

export type TranslationPhase =
  | "queued"
  | "downloading"
  | "initializing"
  | "ready"
  | "translating"
  | "error";

export interface TranslationStatus {
  phase: TranslationPhase;
  progress?: number;
  message?: string;
}

export type TranslationProgress = TranslationStatus;

export interface TranslationConfigureOptions {
  engine: "local" | "libre" | "manual";
  modelId: string;
  libreUrl: string;
}

export interface TranslationPreparationOptions {
  modelId?: string;
  consent?: boolean;
}

export interface TranslationPreparationInfo {
  model: TranslationModel;
  compatibility: ModelCompatibility;
  cache: ModelCacheStatus;
  needsDownload: boolean;
}

export interface TranslationService {
  translate(
    text: string,
    onProgress?: (progress: TranslationProgress) => void,
  ): Promise<string>;
  getStatus(): TranslationStatus;
  subscribeStatus(listener: (status: TranslationStatus) => void): () => void;
  dispose(): void;
  configure?(options: TranslationConfigureOptions): void;
  setApiKey?(key: string): void;
  prepare?(options?: TranslationPreparationOptions): Promise<void>;
  cancelPreparation?(): void;
  getPreparationInfo?(modelId?: string): Promise<TranslationPreparationInfo>;
  getModelCatalog?(): Promise<ModelCompatibility[]>;
  getCapabilities?(): Promise<TranslationCapabilities>;
  getCacheStatus?(modelId?: string): Promise<ModelCacheStatus>;
  deleteModelCache?(modelId?: string): Promise<ModelCacheDeleteResult>;
  testLibreTranslateConnection?(): Promise<void>;
  setLibreTranslateApiKey?(key: string): void;
  getActiveAttempt?(): TranslationLoadAttempt | undefined;
  getSelectedModel?(): TranslationModel | null;
}

export interface TranslateRequest {
  type: "translate";
  id: string;
  text: string;
  modelId: string;
  attempts: TranslationLoadAttempt[];
}

export interface PrepareRequest {
  type: "prepare";
  id: string;
  modelId: string;
  attempts: TranslationLoadAttempt[];
}

export interface CancelRequest {
  type: "cancel";
  id?: string;
}

export type TranslationRequest =
  | TranslateRequest
  | PrepareRequest
  | CancelRequest;

export type TranslationResponse =
  | {
      type: "status";
      phase: TranslationPhase;
      progress?: number;
      message?: string;
    }
  | {
      type: "prepared";
      id: string;
      attempt: TranslationLoadAttempt;
    }
  | { type: "result"; id: string; translation: string }
  | { type: "error"; id: string; message: string }
  | { type: "cancelled"; id: string };
