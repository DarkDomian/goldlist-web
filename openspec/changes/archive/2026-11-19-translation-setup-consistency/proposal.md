# Proposal

## Why

Onboarding and Settings currently keep separate copies of the translation selector, model catalog, preparation, and recovery logic. The two screens already differ in wording and available actions, and every future translation mode would need to be implemented twice. Users also have no explicit manual mode: manual entry is only a failure fallback.

## What Changes

- Extract one shared translation setup component and one state model, used by both onboarding and Settings.
- Replace the bespoke onboarding translation screen with the shared section in a compact, first-run variant while keeping onboarding's required gate and confirmation step.
- Add an explicit `manual` translation mode alongside `local` and LibreTranslate:
  - Settings selects the default mode.
  - Manual mode never loads a local model or calls a remote endpoint.
  - Add Card starts with an empty translation field and does not request automatic translation.
- Extend persisted settings, snapshot parsing, and import/export to accept the manual mode and keep older local/LibreTranslate installations working.
- Keep one behavior for validation, consent, preparation progress, cancellation, retry, incompatible models, endpoint/key editing, and error recovery in both entry points.
- Keep per-card engine overrides, configurable API contracts, language pairs, download resumption, and the interactive tour out of scope; they remain separate backlog epics.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `onboarding`: the translation step becomes the shared setup UI, adds manual mode, and keeps the required readiness gate before confirmation.
- `settings`: the translation section becomes the shared setup UI and adds manual as a persisted default mode.
- `translation`: adds manual mode, where no automatic translation request is made and the learner supplies the translation.
- `translation-engine`: engine choice and setup behavior now cover manual mode and are identical in onboarding and Settings.
- `local-persistence`: manual mode sends nothing to a server and needs no local model.

## Impact

- `src/domain/types.ts`, `src/data/settingsRepository.ts`, `src/data/portability.ts`: `TranslationEngine` gains `manual`; normalization and snapshot parsing accept it while preserving local defaults.
- `src/services/translation/manager.ts` and `src/services/translation/types.ts`: manual mode configuration and request guards.
- `src/features/onboarding/OnboardingPage.tsx` and `src/features/settings/SettingsPage.tsx`: both delegate to the shared setup module.
- `src/features/translation/*`: new shared component, hook/state model, and persistence adapters.
- `src/features/add-card/AddCardDialog.tsx`: manual mode bypasses automatic translation and model preparation.
- `src/app/SettingsContext.tsx`: passes the manual engine to the translation manager.
- Tests: unit/component coverage for the shared setup from both entry points and manual mode; Playwright onboarding, add-card, and offline flows.
