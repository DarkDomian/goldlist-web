# Proposal

## Why

The app currently commits every user to one large browser-only translation model and provides only a passive PWA update banner. Users on weaker devices cannot complete translations reliably, users cannot choose a hosted translation service, and users cannot see which app version is running versus available. This change makes translation setup explicit and device-aware, and makes installed-app updates visible and user-controlled.

## What Changes

- Add an explicit translation setup step to onboarding: local model or LibreTranslate, with local models filtered and annotated by device compatibility.
- Add a complete local model catalog with capability detection for WebGPU, FP16, WASM, memory, and storage; automatically select the best compatible model while keeping incompatible models visible and disabled.
- Allow explicit selection of the public LibreTranslate engine, with optional custom endpoint and API key. Do not send text to a remote translation service unless the user selected it.
- Extend Settings with translation-engine selection, local model choice, compatibility details, cached-model size, delete/re-download controls, and LibreTranslate configuration.
- Prepare the selected local model during onboarding so the first card does not unexpectedly download a model.
- Replace passive PWA update behavior with launch and six-hour update checks, a versioned “Update now / Later” prompt, and safe activation that preserves notebook data.
- Show current and available app versions in Settings with a manual update check.
- Preserve existing behavior: manual translation remains available when the selected engine fails, and local translation remains the default for existing users.

**BREAKING**: The translation behavior is no longer unconditionally local-only. Selecting LibreTranslate intentionally sends submitted English text to the configured endpoint.

## Capabilities

### New Capabilities

- `translation-engine`: Device capability detection, local model catalog and compatibility, engine selection, model preparation/cache management, and LibreTranslate communication.
- `app-updates`: Installed-PWA update discovery, user-controlled activation, failure/offline behavior, and build-version visibility.

### Modified Capabilities

- `translation`: Card-creation translation becomes provider-agnostic; local-only and on-demand-loading requirements are replaced by explicit provider data handling and prepared-model reuse.
- `settings`: Settings gains translation engine, model, compatibility, cache, and LibreTranslate controls.
- `onboarding`: Onboarding gains an explicit translation-engine setup step and prepares the local model before first use.
- `local-persistence`: Remote translation is an explicit opt-in exception to local-only handling; offline guarantees depend on the local engine; updates preserve stored data.

## Impact

- Translation service layer: `src/services/translation/*`, `src/services/ServicesContext.tsx`, `src/domain/types.ts`, `src/data/settingsRepository.ts`, `src/data/portability.ts`.
- UI: onboarding, Settings, Add Card status/failure paths, update prompt, shared busy-state handling.
- PWA/build: `vite.config.ts`, service-worker registration, generated version metadata, `src/main.tsx`.
- Tests: translation client/worker, capability detection, settings, onboarding, app-updates, offline/E2E flows.
- Privacy: optional remote translation only after explicit selection; API keys remain outside exported snapshots.
