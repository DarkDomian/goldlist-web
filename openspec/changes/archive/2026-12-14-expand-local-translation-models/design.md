# Design

## Context

See `proposal.md` for motivation. The current catalog is a static `TRANSLATION_MODELS` array with label, backend, dtype, size, quality, and hardware requirements. Every entry is a TranslateGemma ONNX repository loaded through the `text-generation` pipeline, and the worker always builds the same chat prompt. The shared onboarding/Settings component already renders the catalog and compatibility reasons, so the main work is richer metadata plus pipeline-aware execution.

## Goals / Non-Goals

**Goals:**
- Add one verified compact fixed-pair English → Russian model without changing the active language pair.
- Make language coverage and model tradeoffs first-class catalog data and visible in the shared setup UI.
- Keep TranslateGemma as the automatic default and keep the existing cache, consent, preparation, and recovery behavior per model.
- Support both seq2seq translation models and chat-style text-generation models through one worker contract.

**Non-Goals:**
- Adding other language pairs or per-notebook language selection.
- Ranking models by measured translation quality or benchmarking.
- Replacing the current consent/cache flow or download-resilience backlog item.
- Adding remote provider/model selection.

## Decisions

### Add `Xenova/opus-mt-en-ru` as the compact option

Use the verified Transformers.js/ONNX repo `Xenova/opus-mt-en-ru` (Marian, fixed English → Russian pair, ONNX `quantized`/`q8` weights). The encoder, merged decoder, and tokenizer total roughly 115 MB, so the catalog uses an approximate 120 MB size and a minimum device-memory requirement of 2 GB.

- Rationale: it is small, runs on WebAssembly, and is explicitly limited to the pair the app already supports, so it does not imply untested language coverage.
- Alternative rejected: adding only more TranslateGemma variants. That would not give users a compact fixed-pair choice.

### Catalog metadata: coverage, pipeline task, summary, guidance

Extend `TranslationModel` with:

- `pipelineTask: "text-generation" | "translation"`.
- `coverage`: discriminated union of `fixed-pair` (verified pair list), `multilingual` (tested pair list only), and `unknown`.
- `summary`: one short sentence about what the model is.
- `guidance`: one short sentence about when to choose it.

Add a `modelCoverageLabel()` helper with language labels for the tested `en → ru` pair and a neutral “coverage not specified” fallback. The UI shows the label, size, backend, compatibility, summary, and guidance for every entry, including incompatible ones.

- Rationale: the catalog becomes the source of truth; UI text cannot invent untested coverage.
- Alternative rejected: free-form descriptions in the component. They would drift from catalog metadata and be hard to test.

### Preserve TranslateGemma as the automatic default

Set explicit quality ranks `3` (TranslateGemma WebGPU), `2` (TranslateGemma WASM), and `1` (Opus) so automatic selection remains deterministic and the compact model is never silently preferred. The Opus entry is appended after the TranslateGemma entries, and a saved explicit Opus choice is preserved when compatible.

- Rationale: existing users should not see a model change or a surprise download after upgrading.
- Alternative rejected: choosing the compact model by size. It would change the default and could reduce translation quality without consent.

### Extend load attempts with the pipeline task

Add `task` to `TranslationLoadAttempt`, populated by `loadAttemptsFor()` from the model metadata. The worker receives attempts with the task and chooses the pipeline task from the attempt, so one worker can serve both model families without a separate protocol.

- Rationale: the task is model metadata, not a UI choice, and must travel with the load attempt used for fallback.
- Alternative rejected: inferring the task from the model id or repository name. That couples execution to naming conventions.

### Task-specific invocation and extraction

Keep the existing chat prompt path for `text-generation`. Add a translation path that calls the pipeline with the raw English text and extracts `translation_text`; extend output handling to accept `translation_text` and `generated_text`, while rejecting missing or empty text. The worker dispatches on the loaded attempt's task.

- Rationale: Marian/seq2seq models do not use the Gemma chat template, and their output shape differs.
- Alternative rejected: forcing the chat prompt through every model. It would produce wrong or empty translations.

### UI and parity

Render coverage, summary, and guidance in the shared `TranslationSetup` model list and in the Settings active-model details. Extend the fake service and test helpers only where they enumerate catalog fields; the existing onboarding/Settings shared component keeps both entry points consistent.

## Risks / Trade-offs

- [Compact model quality is lower than the default] → Keep it optional, never auto-select it, label it as a compact fixed-pair choice, and add manual smoke checks for representative words.
- [ONNX repository layout or dtype changes] → Pin the repository id and `q8` attempt in catalog tests; add a worker test for the translation output shape.
- [Older saved settings point to an unknown model id] → Existing automatic selection already falls back to the best compatible model; no settings migration is needed.
- [More catalog entries increase UI density] → Show coverage/summary in compact secondary lines and keep all entries visible for comparison.
- [Device cannot run the compact model] → Existing compatibility reasons and manual/LibreTranslate recovery remain unchanged.

## Migration Plan

No IndexedDB or snapshot migration is required. The new catalog entry is additive, saved model ids are preserved, and an unknown/removed model id falls back through the existing selection logic. Rolling back removes the catalog entry; a saved Opus id then resolves to the existing fallback on next selection.

## Open Questions

None.
