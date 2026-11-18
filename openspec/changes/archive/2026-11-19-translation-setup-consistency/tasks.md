# Tasks

## 1. Manual engine foundation

- [x] 1.1 Extend `TranslationEngine` with `manual` in `src/domain/types.ts`, keep `local` as the default, and verify `npm run typecheck` plus `npm test -- tests/data/settingsRepository.test.ts` cover the new default.
- [x] 1.2 Accept `manual` in `isTranslationEngine` and `normalizeSettings`, keeping unknown or missing values on `local`, and verify `tests/data/settingsRepository.test.ts` covers new, old, and invalid stored values.
- [x] 1.3 Parse and normalize `manual` in `src/data/portability.ts`, keep older snapshots importing as `local`, and verify `tests/data/portability.test.ts` covers export/import round trips and unknown engine rejection.
- [x] 1.4 Teach `TranslationManager` to configure `manual` by cancelling preparation, clearing the selected/prepared model, and reporting a ready status without loading a provider; make `prepare` a no-op and `translate` reject defensively. Verify `tests/services/translationManager.test.ts` asserts no local/remote call is made.
- [x] 1.5 Pass the persisted engine through `SettingsContext` to `translation.configure` for all three modes and verify `tests/features/settings.test.tsx` or a focused context test proves manual selection reaches the manager without preparing a model.

## 2. Shared setup module

- [x] 2.1 Create `src/features/translation/useTranslationSetup.ts` with draft state, immediate/deferred persistence adapters, and derived readiness for local, LibreTranslate, and manual; verify focused hook tests cover all three modes and both adapters.
- [x] 2.2 Add catalog, capabilities, preparation-info, and cache loading to the hook with a single refresh/error path; verify tests cover compatible/incompatible models, cached and uncached models, and cache-inspection failures.
- [x] 2.3 Add consent, pending-download, prepare, confirm, cancel, re-prepare, and delete-cache actions to the hook and verify tests cover consent required, cancellation keeping the previous model, retry after failure, and deletion preserving notebook data.
- [x] 2.4 Add endpoint/key drafts, URL validation, session-key save, and connection testing to the hook and verify tests cover valid/invalid URLs, masked keys, and failed connections in both persistence modes.
- [x] 2.5 Create `src/features/translation/TranslationSetup.tsx` with `onboarding` and `settings` variants; verify component tests cover the three-mode selector, disabled incompatible models, progress and cancel controls, accessible names, and that onboarding hides cache/deletion/diagnostics while Settings shows them.
- [x] 2.6 Ensure equivalent labels, validation, and recovery messages come from the shared component rather than either route; verify a parity test asserts the same engine options and failure messages in both variants.

## 3. Onboarding integration

- [x] 3.1 Replace the bespoke translation step in `src/features/onboarding/OnboardingPage.tsx` with the shared setup component and delete its duplicated catalog/preparation/error state; verify `tests/features/onboarding.test.tsx` still covers the intro, translation step, and confirmation.
- [x] 3.2 Persist onboarding's deferred draft only when finishing, keep **Start learning** disabled until local is cached/prepared or remote/manual is ready, preserve Back/cancel behavior, and verify repository tests prove one write sets `onboardingCompleted` with the chosen mode.
- [x] 3.3 Preserve preparation failure recovery in the shared section and verify onboarding tests cover retry, another model, LibreTranslate, and manual as recovery paths.
- [x] 3.4 Update Playwright onboarding helpers and verify `tests/e2e/goldlist.spec.ts` covers local, LibreTranslate, and manual onboarding, including the disabled gate before readiness.
- [x] 3.5 Update the onboarding and translation-setup sections of `README.md` and `docs/manual-checks.md` for the shared first-run UI and manual mode, and verify the documented steps match the rendered controls.

## 4. Settings integration

- [x] 4.1 Replace the duplicated translation controls in `src/features/settings/SettingsPage.tsx` with the shared setup component and remove its parallel catalog/capabilities/preparation state; verify `tests/features/settings.test.tsx` still covers theme, examples, data, updates, and translation sections.
- [x] 4.2 Verify immediate persistence for engine, model, and endpoint changes, including the uncached-model consent dialog and cancel-keeps-previous behavior, with Settings tests.
- [x] 4.3 Verify Settings still shows active model, backend, capabilities, cache size, delete/re-prepare, and connection testing through the shared component, with Settings tests.
- [x] 4.4 Add manual mode to Settings tests and verify selecting it persists, hides local and remote controls, and leaves notebook data untouched.
- [x] 4.5 Update Playwright Settings coverage and verify switching between all three modes and configuring an endpoint works in `tests/e2e/goldlist.spec.ts`.
- [x] 4.6 Update the Settings translation section of `README.md` and `docs/manual-checks.md` for the shared setup and hidden controls per mode, and verify the documented steps match the rendered controls.

## 5. Add Card manual mode

- [x] 5.1 Bypass automatic translation in `src/features/add-card/AddCardDialog.tsx` when manual mode is selected while still fetching examples according to the configured example mode; verify `tests/features/addCard.test.tsx` covers an empty translation field and populated candidates.
- [x] 5.2 Require a non-empty translation before saving in manual mode and verify the card is not saved and an actionable message is shown.
- [x] 5.3 Assert manual card creation makes no local preparation or remote translation call and verify the test spies on `prepare`/`translate`.
- [x] 5.4 Add a Playwright manual-mode flow and verify adding a card with a typed translation works end to end.
- [x] 5.5 Verify manual mode remains usable offline and that `tests/e2e/offline.spec.ts` covers adding a card with no translation request.
- [x] 5.6 Add the manual Add Card flow to `docs/manual-checks.md` and verify it states that no model or endpoint is contacted.

## 6. Documentation and integration verification

- [x] 6.1 Cross-check `README.md` and `docs/manual-checks.md` against the finished UI for shared setup, manual mode, and no-request behavior, and verify no stale onboarding or Settings instructions remain.
- [x] 6.2 Verify existing data compatibility by opening a pre-change settings record and snapshot through normalization/import tests without a Dexie version bump.
- [x] 6.3 Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:bundle`, and `npm run test:e2e`; record the results.
- [x] 6.4 Update `docs/backlog.md`: move the shared-setup items to Resolved, remove the now-covered default manual mode from the mode-selection epic, and leave per-card overrides and the other epics in To implement.

## Workflow follow-up

- Archive the change after all tasks and review checks pass.
- Re-run `openspec validate --all --strict` after archiving.

## Verification results

- `npm test`: 38 files, 285 tests passed.
- `npm run typecheck`: passed.
- `npm run lint`: passed with 0 errors and 8 pre-existing React fast-refresh warnings.
- `npm run build`: passed; PWA precache generated.
- `npm run check:bundle`: passed; initial JavaScript 122.33 kB gzipped against a 500 kB budget.
- `npm run test:e2e`: 14 Playwright tests passed.
