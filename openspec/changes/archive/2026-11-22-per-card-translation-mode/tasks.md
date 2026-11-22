# Tasks

## 1. Default remote endpoint

- [x] 1.1 Change `DEFAULT_LIBRE_TRANSLATE_URL` to `https://libretranslate.com/translate` and update the Settings placeholder to match; verify `tests/data/settingsRepository.test.ts` covers the new default, the legacy bare official URL, custom endpoints, and invalid values.
- [x] 1.2 Normalize only the legacy official bare host to the new default in `normalizeLibreTranslateUrl`, leaving custom endpoints unchanged; verify focused normalization tests prove the legacy and custom cases.
- [x] 1.3 Update snapshot and translation-setup expectations for the new default; verify `tests/data/portability.test.ts` and `tests/features/translationSetup.test.tsx` pass, including export/import round trips.
- [x] 1.4 Add or extend a LibreTranslate client test using the default endpoint; verify requests target exactly one `/translate` suffix and trailing-slash input is not duplicated.
- [x] 1.5 Update the README default-endpoint sentence to `https://libretranslate.com/translate` and verify no stale bare default remains in docs.

## 2. Per-card mode state and selector

- [x] 2.1 Add a `cardEngine` state seeded from `settings.translationEngine` when Add Card opens, and render an accessible three-mode selector with Local model, LibreTranslate, and Manual; verify `tests/features/addCard.test.tsx` covers the default selection and all three labels.
- [x] 2.2 Apply the card mode by configuring the shared translation service while the dialog is open and restoring the persisted Settings configuration on close or unmount; verify tests assert the selected mode is configured for translation and the Settings configuration is restored afterward without writing settings.
- [x] 2.3 Disable the selector while translating, preparing, downloading, or saving; verify a test attempts to change mode during an in-flight translation and confirms the selection cannot change.
- [x] 2.4 Preserve the entered word, selected examples, and fetched candidates across mode changes, and do not reset selected examples on retry; verify tests change modes after selecting examples and confirm everything remains.
- [x] 2.5 Invalidate a provider-generated translation on mode change while preserving user-typed text; verify tests cover both the cleared generated result and the retained typed result.
- [x] 2.6 Validate the persisted remote endpoint before a card-level remote request, explain an unusable endpoint, link to the Settings translation section, and keep the card usable in manual mode; verify tests assert no request is made and the link points to Settings.

## 3. Card-mode translation and recovery

- [x] 3.1 Route local preparation, consent, and translation through `cardEngine`; verify an uncached local card selection still asks for consent and a cached selection translates without changing Settings.
- [x] 3.2 Make consent and failure recovery actions change only the card mode: "Use LibreTranslate", "Enter manually", retry, and cancel; verify tests assert the persisted engine, model, and endpoint remain unchanged.
- [x] 3.3 Apply Manual based on the card mode in save validation and bypass all translation work; verify tests cover an empty required field, no `prepare`/`translate`/`getPreparationInfo` calls, and a successful typed translation.
- [x] 3.4 Verify a saved per-card override does not affect the next Add Card session and that Settings reflects the persisted default; cover this in `tests/features/addCard.test.tsx`.

## 4. End-to-end and documentation

- [x] 4.1 Add a Playwright flow that overrides the card mode in Add Card, saves the card, and confirms Settings and the next Add Card session keep the persisted default; verify `tests/e2e/goldlist.spec.ts` passes.
- [x] 4.2 Add or extend a Playwright flow for manual per-card entry and recovery without a model or endpoint request; verify the relevant local or offline scenario remains green.
- [x] 4.3 Update `README.md` and `docs/manual-checks.md` with the per-card selector, scoped override behavior, recovery rules, and fixed endpoint; verify the documented steps match the rendered controls.
- [x] 4.4 Move the per-card translation mode item to Resolved in `docs/backlog.md` and verify no implemented behavior remains under To implement.

## 5. Integration verification

- [x] 5.1 Verify existing data compatibility without a Dexie version bump by running settings normalization and snapshot import tests with legacy endpoint values; confirm cards, examples, and attempts are untouched.
- [x] 5.2 Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:bundle`, and `npm run test:e2e`; record the results.
  - `npm test`: 39 files, 302 tests passed.
  - `npm run typecheck`: passed.
  - `npm run lint`: 0 errors, 8 pre-existing fast-refresh warnings.
  - `npm run build`: passed.
  - `npm run check:bundle`: 122.39 kB gzipped initial JavaScript (500 kB budget), service worker 1.74 kB.
  - `npm run test:e2e`: 16 tests passed, including per-card override and manual recovery flows.

## Workflow follow-up

- Archive the change after all tasks and review checks pass.
- Re-run `openspec validate --all --strict` after archiving.
