# Tasks

## 1. Catalog metadata and compact model

- [x] 1.1 Extend `TranslationModel` with `pipelineTask`, `coverage`, `summary`, and `guidance`, and add `TranslationLoadAttempt.task`; verify `npm run typecheck` reports the expected required-field migrations.
- [x] 1.2 Add `Xenova/opus-mt-en-ru` to `TRANSLATION_MODELS` with WASM/q8, approximately 120 MB, a 2 GB memory floor, fixed English → Russian coverage, and compact-model guidance; verify `tests/services/translationModels.test.ts` asserts its id, task, dtype, size, and load attempt.
- [x] 1.3 Add explicit quality ranks so TranslateGemma remains the automatic default and Opus is an explicit choice; verify capability selection tests still choose TranslateGemma on WebGPU and WASM devices unless Opus is saved.
- [x] 1.4 Add a coverage-label helper for fixed-pair, multilingual, and unknown metadata; verify unit tests cover English → Russian labels, multilingual tested-pair wording, and the “coverage not specified” fallback.

## 2. Compatibility, selection, and cache

- [x] 2.1 Verify the new model’s requirements against capability detection and expose it as compatible on WASM devices while keeping WebGPU-only reasons visible; verify `tests/services/translationCapabilities.test.ts` covers compatible, incompatible, and storage-limited cases.
- [x] 2.2 Verify explicit Opus selection survives compatible capability checks and falls back to the best compatible model when unsupported; verify selection tests cover saved Opus, saved incompatible Opus, and no-saved-choice behavior.
- [x] 2.3 Verify model cache matching stays isolated per repository and the compact model does not report TranslateGemma cache entries as its own; verify focused model-cache tests.

## 3. Pipeline-aware worker

- [x] 3.1 Update `loadAttemptsFor()` to populate the pipeline task for both model families; verify model and translation-worker tests receive the task in generated attempts.
- [x] 3.2 Route worker loading through the attempt’s declared task and retain the existing chat prompt and generated-text path for text-generation models; verify worker-core tests assert the chat prompt is unchanged.
- [x] 3.3 Add translation-pipeline invocation and `translation_text` extraction, including empty/unexpected output failures; verify worker-core tests cover translation output, generated output, and actionable errors.
- [x] 3.4 Verify the local translation service reaches the worker with the selected model’s attempts and task; verify service tests cover both pipeline tasks without changing preparation or cancellation behavior.

## 4. Shared model-choice UI

- [x] 4.1 Render model coverage, size, backend, compatibility, summary, and guidance in the shared onboarding/Settings model list, including incompatible entries; verify `tests/features/translationSetup.test.tsx` asserts the compact and multilingual descriptions and reasons.
- [x] 4.2 Show coverage and summary for the active model in Settings diagnostics; verify `tests/features/settings.test.tsx` covers the active-model details.
- [x] 4.3 Add compact layout and styling for the new metadata lines without breaking the 44 px radio target or mobile width; verify feature tests and the mobile Playwright layout check remain green.
- [x] 4.4 Verify the fake translation service and shared test helpers expose the expanded catalog consistently; verify onboarding, Add Card, and Settings tests still select models by catalog id.

## 5. Documentation and user flows

- [x] 5.1 Update `README.md` with the compact fixed-pair model, coverage/tradeoff guidance, the unchanged default, and the English → Russian scope; verify no documentation claims untested language coverage.
- [x] 5.2 Update `docs/manual-checks.md` with selecting/preparing the compact model, comparing it with TranslateGemma, verifying cache isolation, and confirming the default is unchanged.
- [x] 5.3 Add or extend a Playwright flow that opens model choices, sees coverage/guidance, selects the compact model, and prepares it without changing the default for a fresh session; verify `tests/e2e/goldlist.spec.ts` passes.

## 6. Integration verification

- [x] 6.1 Run the model catalog, capability, cache, worker, setup, settings, onboarding, and Add Card test suites; verify the compact and multilingual model paths both translate or fail with the documented recovery.
- [x] 6.2 Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run check:bundle`, and `npm run test:e2e`; record the results.

## Workflow follow-up

- Archive the change after review and verification pass.
- Re-run `openspec validate --all --strict` after archiving.
