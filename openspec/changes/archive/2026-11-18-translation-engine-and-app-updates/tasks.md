# Tasks

## 1. Settings and data foundation

- [x] 1.1 Add `TranslationEngine` and the new translation settings fields to `src/domain/types.ts` with local defaults, and verify `npm test -- tests/data/settingsRepository.test.ts` covers defaults for new and existing settings.
- [x] 1.2 Validate and normalize `translationEngine`, `translationModelId`, and `libreTranslateUrl` in `src/data/settingsRepository.ts`, and verify invalid stored values fall back to defaults in settings tests.
- [x] 1.3 Extend `completeOnboarding` to accept the chosen translation settings while preserving existing callers, and verify onboarding repository tests persist the choice.
- [x] 1.4 Update `parseSettings` in `src/data/portability.ts` to preserve known translation settings and default missing fields, and verify portability tests still accept older snapshots.
- [x] 1.5 Add a session-only LibreTranslate secret module with set/clear/read behavior, and verify unit tests prove the key is not part of `Settings` or exported snapshots.
- [x] 1.6 Confirm existing IndexedDB databases open without a Dexie version bump by testing an old settings record through `normalizeSettings`, and verify no destructive migration is added.

## 2. Capabilities, model catalog, and cache

- [x] 2.1 Add the static local model/backend catalog in `src/services/translation/models.ts`, including ids, labels, model ids, backend, dtype, size, quality, and requirements, and verify a catalog test covers every entry having a unique id.
- [x] 2.2 Add pure compatibility and auto-selection functions in `src/services/translation/capabilities.ts`, and verify tests cover WebGPU/F16, WASM-only, insufficient storage, unknown APIs, saved-incompatible fallback, and no-compatible-model cases.
- [x] 2.3 Add browser capability detection for WebGPU, `shader-f16`, adapter limits, WASM SIMD/threads, device memory, storage estimate, and Cache Storage, and verify tests mock missing/partial browser APIs without throwing.
- [x] 2.4 Add model cache inspection, approximate size reporting, and targeted deletion in `src/services/translation/modelCache.ts`, and verify tests cover cached, missing, unknown-layout, and delete-failure cases.
- [x] 2.5 Add a cache-status fallback that never deletes IndexedDB data, and verify tests assert notebook tables are untouched when model files are removed.

## 3. Translation providers and manager

- [x] 3.1 Extend `src/services/translation/types.ts` and the worker protocol with `prepare`, `cancel`, and ordered load attempts, and verify typecheck plus worker protocol tests compile and pass.
- [x] 3.2 Update `loadTranslationModel` and `worker.ts` to try ordered attempts, report WebGPU-to-WASM fallback, and expose preparation completion/errors, and verify worker-core tests cover success, fallback, and total failure.
- [x] 3.3 Rename `WorkerTranslationService` to `LocalTranslationService` and add prepare, cancel, concrete model/config handling, and stale-result guarding, and verify client tests cover prepare, translate, cancel, timeout, and worker error paths.
- [x] 3.4 Add `LibreTranslateService` with a 20-second abort timeout, endpoint normalization, optional API key, response parsing, and explicit offline/unreachable/auth/rate-limit/server/invalid-response errors, and verify unit tests cover each category.
- [x] 3.5 Add `TranslationManager` to delegate to the active provider, expose catalog/capability/cache/prepare/consent methods, invalidate stale results on engine changes, and verify manager tests cover local/remote switching and cancellation.
- [x] 3.6 Wire `TranslationManager` into `ServicesContext` and apply persisted settings from `SettingsContext` without creating a worker until preparation or translation is requested, and verify services/settings tests confirm no eager worker creation.
- [x] 3.7 Update `FakeTranslationService` and test helpers to support preparation and consent states, and verify existing feature and E2E helpers compile and pass.
- [x] 3.8 Add a real-browser smoke path for the selected model/backend and LibreTranslate request shape, and verify the manual smoke notes record the expected endpoint payload and fallback behavior.

## 4. Onboarding translation setup

- [x] 4.1 Add the translation setup step after the intro with Local/LibreTranslate choice, compatibility-aware model list, and best-compatible default, and verify onboarding tests cover local default, API choice, and no-compatible-model states.
- [x] 4.2 Add local preparation progress, cancel, retry, alternate-model, and switch-to-LibreTranslate actions, and verify onboarding tests cover each recovery path without losing the step.
- [x] 4.3 Gate the confirmation step on a ready local model or an API choice, show the selected engine in the setup summary, and verify onboarding tests persist the engine and `onboardingCompleted` together.
- [x] 4.4 Preserve the existing onboarding theme, freeze, cutoff, and language-pair displays, and verify the existing onboarding suite still passes.

## 5. Settings and card creation

- [x] 5.1 Add a Translation section to `SettingsPage` with engine switch, model catalog, compatibility reasons, backend summary, cache status, delete, and prepare actions, and verify Settings tests cover selection, disabled models, and cache deletion.
- [x] 5.2 Add download consent for uncached model selection with estimated size and preserve the previous engine when a model is incompatible, and verify Settings tests cover consent cancel and incompatible selection.
- [x] 5.3 Add LibreTranslate URL and session API-key fields, a connection test, and privacy/rate-limit notes, and verify Settings tests cover masked keys, custom URLs, and failed connection messages.
- [x] 5.4 Add Add Card handling for an uncached local model: show size, ask for consent, and offer LibreTranslate and manual entry, and verify feature tests prove the entered word survives cancel, retry, and engine switch.
- [x] 5.5 Update Add Card failure and shared status handling for remote translation, runtime fallback, download cancellation, and manual recovery, and verify translation and Add Card tests cover each state.
- [x] 5.6 Update README translation, privacy, storage, and API-key documentation and verify the documented commands and model behavior match the implementation.

## 6. Installed app updates

- [x] 6.1 Emit `version.json` with version/build id at build time, define `__BUILD_ID__`, and exclude the file from Workbox precache, and verify `npm run build` produces the manifest and the service-worker manifest does not include it.
- [x] 6.2 Add an update service that inspects waiting workers, fetches uncached version metadata, checks at launch and every six hours, retries online, and supports manual checks, and verify fake-timer tests cover launch, interval, offline, online retry, waiting, and error states.
- [x] 6.3 Extend `UpdatePrompt` with current/available versions, Update now/Later, session dismissal, and one reload after `controllerchange`, and verify component tests cover activation and dismissal.
- [x] 6.4 Add an interaction lock and acquire it from the add-card dialog and active distillation answers, and verify tests prove the update prompt waits until each interaction ends.
- [x] 6.5 Add Settings current/available version display, manual check status, and update action, and verify Settings tests cover up-to-date, available, and failed-check states.
- [x] 6.6 Confirm activation never clears IndexedDB or notebook caches, and verify an upgrade test keeps cards, settings, examples, attempts, and exported data available.
- [x] 6.7 Document the installed-app update flow, version metadata, and rollback behavior in README and verify the documented deployment steps remain accurate.

## 7. Integration and verification

- [x] 7.1 Update Playwright onboarding coverage for the translation setup, API choice, and local preparation gating, and verify `npm run test:e2e` passes the onboarding flow.
- [x] 7.2 Extend offline/E2E coverage for cached local translation and remote-engine offline fallback, and verify the offline spec passes without relying on a live third-party service.
- [x] 7.3 Add repeatable manual smoke checks for real model download, WebGPU fallback, cache deletion/re-download, LibreTranslate failure, and the update prompt, and verify `docs/manual-checks.md` describes each expected result.
- [x] 7.4 Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, and `npm run check:bundle`; fix failures and verify all commands exit successfully with no new lint errors.
- [ ] 7.5 Perform a real-browser smoke test of onboarding download consent, a translated card, engine switching, cached offline translation, and an installed-PWA update, and record the observed results.

## Workflow follow-up

- Mark the two backlog epics current after implementation and review, leaving external word intake as the next backlog item.
- Archive the change after project review and verification are complete.
