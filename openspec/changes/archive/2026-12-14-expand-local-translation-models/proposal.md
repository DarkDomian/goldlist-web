# Proposal

## Why

The local translation catalog currently exposes only two TranslateGemma variants, both backed by the same large multilingual text-generation model. Learners cannot choose a compact fixed-pair model, and the UI gives no language-coverage or tradeoff guidance, so the faster low-memory option is invisible even though the app already supports model selection and caching.

## What Changes

- Add a verified compact English → Russian fixed-pair local model, `Xenova/opus-mt-en-ru` (ONNX/Transformers.js, Marian translation pipeline, WASM), alongside the existing TranslateGemma variants.
- Extend catalog metadata with pipeline task, language coverage, a short model summary, and selection guidance. Coverage distinguishes fixed-pair, multilingual, and unknown metadata and records only tested language pairs.
- Show the coverage label and short summary in the shared onboarding/Settings model list, plus compatibility and size, so users can compare a compact fixed-pair model with the larger multilingual model.
- Keep TranslateGemma as the automatic default on compatible devices; the compact model becomes an explicit, compatible choice rather than a silent replacement.
- Extend the local translation worker to run both `text-generation` chat models and `translation` seq2seq models, including the correct output extraction for each pipeline.
- Add tests for fixed-pair and multilingual metadata, unknown coverage, compatibility guidance, model selection, worker invocation, and cache isolation.
- Update README and manual checks with the expanded catalog and model-choice guidance.

**Out of scope:** adding other language pairs, per-notebook language selection, identity/meaning pairs, additional remote API contracts, and download-resilience work. English → Russian remains the only active translation pair in this change.

## Capabilities

### New Capabilities

<!-- None. -->

### Modified Capabilities

- `translation-engine`: expand and describe the local model catalog, distinguish fixed-pair and multilingual coverage, preserve default selection, and support loading and running translation-pipeline models.

## Impact

- `src/services/translation/models.ts`: catalog metadata and load attempts.
- `src/services/translation/capabilities.ts`: compatibility/selection coverage for the new model.
- `src/services/translation/workerCore.ts` and `worker.ts`: pipeline task routing and translation output extraction.
- `src/features/translation/TranslationSetup.tsx` and `src/ui/styles.css`: model summaries, coverage labels, and guidance.
- `src/services/translation/fake.ts` and tests/helpers: catalog parity for E2E and component tests.
- Tests: model catalog, capabilities, worker core, translation setup, settings/onboarding integration, and E2E.
- Docs: `README.md` and `docs/manual-checks.md`.
