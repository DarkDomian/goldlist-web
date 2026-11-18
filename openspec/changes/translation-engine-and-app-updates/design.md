# Design

## Context

See `proposal.md` for motivation and the delta specs for required behavior.

Current constraints:

- Translation is a singleton `TranslationService` created in `ServicesContext`. The production implementation is a Web Worker using Transformers.js with one fixed model and an internal WebGPU-to-WASM fallback.
- The worker loads the model on the first `translate` call. There is no prepare step, model catalog, capability detection, or alternate provider.
- Settings are stored as one normalized object in IndexedDB and exported with the notebook snapshot. Tatoeba is currently the only network dependency.
- The PWA uses `generateSW`, manual registration, `skipWaiting: false`, and a banner that only knows a waiting worker exists. It has no periodic check, version comparison, or busy-state deferral.
- The app version comes from `__APP_VERSION__`; no build identifier or remote version metadata exists.

## Goals / Non-Goals

**Goals:**

- Make translation engine selection explicit, persistent, and device-aware.
- Keep local translation the default and preserve manual fallback.
- Prepare local models during onboarding and reuse cached files.
- Add a user-controlled installed-app update flow with version visibility and data safety.
- Keep the changes additive and compatible with existing IndexedDB data.

**Non-Goals:**

- Supporting arbitrary third-party translation providers.
- Supporting arbitrary model families or runtime adapters beyond the initial local catalog.
- Background sync or silent update activation.
- Changing the fixed Russian/English language pair.
- Adding accounts, telemetry, or server-side notebook storage.

## Decisions

### 1. Add a translation manager above provider implementations

Introduce a `TranslationManager` that implements the existing `TranslationService` contract and delegates to one active provider:

- `LocalTranslationService` (renamed from `WorkerTranslationService`) owns the worker.
- `LibreTranslateService` owns HTTP translation.
- A session-only `TranslationSecrets` module holds the LibreTranslate API key.

`TranslationManager` also exposes preparation, configuration, catalog, capability, cache, and LibreTranslate connection methods. `ServicesContext` creates it once. `SettingsContext` applies persisted settings to it whenever they change. Onboarding can call `prepare(config)` with an explicit selection before persisting it.

Why: this keeps card creation, status bars, and tests consuming one stable interface while isolating provider-specific behavior. Alternatives considered: branching inside `AddCardDialog` (leaks provider logic into UI) and replacing the service on every settings change (loses shared status and risks racing consumers).

### 2. Represent the catalog as model/backend variants

Create a static catalog in `src/services/translation/models.ts`. Each entry has:

- stable id, label, model id, backend (`webgpu` or `wasm`), dtype, approximate size, quality rank, and requirements.

Initial entries use the existing `onnx-community/translategemma-text-4b-it-ONNX` model:

- `translategemma-4b-q4f16-webgpu`: WebGPU + `shader-f16`, fastest/highest quality.
- `translategemma-4b-q4-wasm`: WASM q4 fallback.

The model id is shared, so switching variants does not imply a different model family. A future model family must add its own runtime adapter before appearing in the catalog. This avoids claiming support for models the worker cannot run.

Why: the current worker is a text-generation pipeline, and pretending arbitrary Transformers.js translation models are drop-in would create hidden incompatibilities. Alternatives considered: exposing only a model name (no backend choice) loses the compatibility explanation; adding a second model family now requires a second adapter and unverified dependencies.

### 3. Detect capabilities in the main thread and pass an ordered load plan to the worker

Add `src/services/translation/capabilities.ts`:

- WebGPU: `navigator.gpu`, `requestAdapter()`, `adapter.features.has("shader-f16")`, relevant adapter limits.
- WASM: basic `WebAssembly` support plus SIMD validation; threads are treated as optional.
- Memory: `navigator.deviceMemory` when available.
- Storage: `navigator.storage.estimate()` for quota/usage.
- Cache availability: Cache Storage support.

Compatibility returns `{ compatible, reason, attempts }`, where `attempts` is an ordered list of concrete `{ backend, dtype }` choices. A WebGPU-capable device gets `webgpu/q4f16` then `wasm/q4`; a WASM-only device gets `wasm/q4`. Unknown APIs do not crash the app: unknown memory is reported but does not block; unknown storage is reported but only blocks when a known quota is smaller than the model.

Auto-selection ranks compatible entries by quality, then chooses the best one that fits storage. A saved incompatible choice falls back to the best compatible entry and surfaces the reason.

Why: detecting before loading avoids downloading an unusable model and makes disabled states explainable, while the ordered plan preserves the existing WebGPU-to-WASM recovery. Alternative considered: a single attempt, which makes the user retry manually after a recoverable WebGPU failure.

### 4. Extend the worker protocol with prepare, cancel, and an ordered load plan

Extend the worker messages:

- `prepare` with `{ modelId, attempts }` → status and completion.
- `translate` with existing text request.
- `cancel` to terminate the current preparation request.

`loadTranslationModel` tries the ordered attempts, reports the switch when it moves from WebGPU to WASM, and returns the attempt that succeeded. When all attempts fail, the manager marks the model failed and offers retry, another compatible model, or LibreTranslate.

The worker caches the prepared generator by model/backend/dtype. Changing model or backend disposes and recreates the worker. `prepare()` is idempotent.

Why: explicit plans make the UI and worker agree while keeping automatic local fallback; the status message explains any second download. Alternative considered: leaving fallback implicit in the worker, which makes Settings unable to explain which backend ran.

### 5. Store engine/model/URL in settings; keep API keys out of snapshots

Add to `Settings`:

- `translationEngine: "local" | "libre"`
- `translationModelId: string`
- `libreTranslateUrl: string`

Defaults: local engine, auto-selected model id, and a documented LibreTranslate-compatible default URL. Existing users normalize to those defaults. `normalizeSettings`, `parseSettings`, `completeOnboarding`, and onboarding tests are updated.

The API key is held only in `sessionStorage` and the manager's memory. It is never part of `Settings`, IndexedDB notebook data, or exported snapshots. A password field can replace or clear it for the session.

Why: additive settings avoid a Dexie version bump, and excluding the key from the snapshot prevents accidental credential export. Alternative considered: storing the key in `Settings`, which would require data-portability changes and increase leak risk.

### 6. Use one LibreTranslate adapter with explicit failure categories

`LibreTranslateService` sends `POST {url}/translate` with:

- `q`: submitted English text
- `source: "en"`, `target: "ru"`, `format: "text"`
- `api_key` only when configured

It uses an AbortController timeout of 20 seconds, parses `translatedText`, and maps failures to: invalid configuration, offline, unreachable/CORS, authentication, rate limit, server error, or invalid response. It never retries against a different provider.

Why: LibreTranslate-compatible endpoints differ in CORS, keys, and rate limits; explicit categories produce actionable UI. Alternative considered: automatic fallback to a second public instance, which would violate explicit consent and make failures unpredictable.

### 7. Model cache management uses Cache Storage with a conservative fallback

Add `modelCache.ts` that:

- Determines whether catalog model files appear in the Transformers.js cache.
- Reports approximate model size from the catalog and origin usage from `navigator.storage.estimate()`.
- Deletes only entries associated with the selected model, or the whole known Transformers cache when the cache layout cannot be inspected.
- Never touches IndexedDB notebook tables.

If cache inspection is unsupported, the UI shows “cache status unknown” and still offers a safe “delete downloaded model files” action that only removes the known model cache.

Why: model files are large and users need a recovery path, but deleting the wrong cache could force an unnecessary app-shell download. Alternative considered: deleting all origin caches, which risks removing app assets.

### 8. Onboarding prepares the local model before completion

The onboarding flow becomes:

1. Intro/method explanation.
2. Translation setup: local or LibreTranslate; local model catalog with compatibility; default to the best compatible local model.
3. Preparation (local only): progress, cancel, retry, choose another model, or switch to LibreTranslate.
4. Confirmation: freeze/cutoff/theme/translation summary; finish persists engine choice and `onboardingCompleted`.

The finish button is disabled while local preparation is running. API selection skips preparation and shows the data-handling explanation. Existing users with `onboardingCompleted = true` are not sent back through onboarding; their local engine is configured without downloading. On the first card, if the selected model is not cached, Add Card shows the estimated download and asks for consent before preparing it, with LibreTranslate and manual entry as alternatives. The same consent applies after cache eviction and when changing models from Settings.

Why: this prevents a first-card download surprise and gives users a clear recovery path. Alternative considered: preparing only on first translation, which preserves the current surprise and blocks the first card.

### 9. Generate a build manifest and use it for update discovery

At build time, emit `version.json` containing `{ version, buildId }`. Define `__BUILD_ID__` for the app shell. Add `version.json` to the Workbox ignore list so it is not precached; fetch it with `cache: "no-store"` and a timestamp query.

`updateService` becomes the single source of update state:

- On startup: inspect `registration.waiting`, fetch `version.json`, and call `registration.update()` when online.
- Every six hours: repeat while the app is open.
- On `online`: retry a missed check.
- `checkForUpdate({ manual })` performs the same flow and reports status.
- State: `idle`, `checking`, `available`, `up-to-date`, `error`, with current/available version and waiting worker.

Why: this keeps `generateSW`, avoids a custom service worker, and still provides a version label. Build ids make every deployment detectable even when `package.json` version is unchanged. Alternative considered: `injectManifest` with a custom worker message API, which gives stronger version coupling but adds service-worker maintenance risk.

### 10. Gate the update prompt on active interactions

Add a small subscribable interaction lock (`beginInteraction` / `endInteraction`, plus a React hook). The add-card dialog acquires it while open; distillation acquires it while an answer is being entered or submitted. `UpdatePrompt` renders only when an update is available and the lock count is zero.

“Update now” posts `SKIP_WAITING` to the waiting worker and reloads once on `controllerchange`. “Later” stores the dismissed build id in `sessionStorage` so the prompt does not repeat during the session. Settings exposes the same state and a manual check.

Why: a banner that appears mid-answer is disruptive, and a reload mid-save can lose an unsaved card. Alternative considered: showing the banner only on Settings, which makes updates easy to miss.

### 11. Preserve data with additive migration and no cache clearing

No Dexie version bump is required because all new settings fields are additive and normalized on read. Model files live in Cache Storage, not IndexedDB. `cleanupOutdatedCaches` remains enabled, but no code clears notebook data, IndexedDB, or all caches on activation.

Rollback is a static redeploy of the previous build; settings normalization accepts missing new fields. Database migrations remain forward-only.

Why: this is the least risky path for existing users. Alternative considered: a schema migration to move settings into nested objects, which adds risk without user-visible benefit.

## Risks / Trade-offs

- [Large model downloads fail or exhaust storage] → Check storage before selection, show size, require consent when a download is needed, allow cancel/retry, delete model files, and keep LibreTranslate/manual entry available.
- [WebGPU failure triggers a second large WASM download] → Report the fallback before it starts, include both attempts in storage guidance, and let the user cancel.
- [Default public LibreTranslate instance requires a key or blocks CORS] → Verify the default during implementation, show endpoint/key fields, provide a “Test connection” action, and report failures instead of silently switching providers.
- [Capability detection is imperfect across browsers] → Treat unknown values as unknown rather than fatal, keep the WASM fallback, and expose a plain-language compatibility reason.
- [Transformers.js cache layout is not a public contract] → Prefer targeted deletion; if inspection fails, delete only the known model cache and label status as unknown.
- [Update check sees a new `version.json` before a waiting worker] → Only offer activation when a waiting worker exists; show “preparing update” while `registration.update()` completes.
- [A reload during card creation loses input] → Interaction lock defers the prompt until the dialog or distillation answer is finished.
- [API key exposure through client-side storage] → Keep it session-only, mask it, never export it, and document that a custom endpoint receives submitted text.
- [Switching engines mid-translation returns a stale result] → Use a manager generation token and ignore results from a disposed provider.

## Migration Plan

1. Add additive settings fields and normalization defaults; existing users keep local translation.
2. Add the capability/catalog/manager/provider layers behind the existing `TranslationService` contract.
3. Add onboarding setup and Settings controls, then route Add Card through the manager.
4. Emit `version.json` and `__BUILD_ID__`; add update checking, prompt gating, and Settings update controls.
5. Verify existing IndexedDB databases, exported snapshots, and offline local translation.
6. Deploy static assets and service worker together. If needed, roll back by redeploying the previous build; no destructive data migration is performed.

## Open Questions

- Which public LibreTranslate-compatible endpoint is reliably keyless and CORS-enabled at implementation time? The fallback is to require an API key or a custom endpoint while keeping the same behavior.
- What exact cache key prefix and size reporting does the current Transformers.js version expose? The fallback is the conservative cache-status-unknown path.
