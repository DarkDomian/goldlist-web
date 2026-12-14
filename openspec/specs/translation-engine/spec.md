# translation-engine Specification

## Purpose
Lets users choose a translation engine that fits their device and privacy preference, while keeping incompatible local models understandable and recoverable.

## Requirements

### Requirement: Local model catalog visibility

The system SHALL present every built-in local translation model with its label, approximate download size, supported backend, compatibility status, language coverage, and a short intended-use summary. Incompatible models SHALL remain visible with a compatibility reason and SHALL NOT be selectable.

#### Scenario: Incompatible model is visible

- **WHEN** the user views local model choices on a device that cannot run a listed model
- **THEN** that model is shown as unavailable with a reason and cannot be selected

#### Scenario: Compatible model is selectable

- **WHEN** a model satisfies the detected device requirements
- **THEN** the user can select it

#### Scenario: Coverage and summary are visible

- **WHEN** the user views a local model in onboarding or Settings
- **THEN** its language coverage, approximate size, backend, compatibility, and short intended-use summary are visible

#### Scenario: Incompatible model keeps its summary

- **WHEN** a listed model is incompatible with the current device
- **THEN** its coverage and summary remain visible next to the compatibility reason

### Requirement: Device capability detection

The system SHALL detect WebGPU availability, required GPU features, WebAssembly capabilities, device memory, and available storage before recommending a local model. Missing or unsupported detection APIs SHALL be treated conservatively rather than preventing the app from starting.

#### Scenario: WebGPU is unavailable

- **WHEN** the browser does not expose a usable WebGPU adapter
- **THEN** WebGPU-only models are marked incompatible and compatible WebAssembly models remain available

#### Scenario: Capability APIs are missing

- **WHEN** the browser does not expose device memory or storage estimates
- **THEN** the app still evaluates models using the capabilities it can detect

#### Scenario: Storage is insufficient

- **WHEN** available storage is below a model's required download size
- **THEN** that model is marked incompatible with a storage explanation

### Requirement: Automatic model selection

The system SHALL automatically select the highest-quality compatible local model that fits available storage when the user has not chosen one. It SHALL never select a model marked incompatible and SHALL report when no local model is available.

#### Scenario: Best compatible model is selected

- **WHEN** multiple local models are compatible and the user has no saved model choice
- **THEN** the highest-quality compatible model is selected

#### Scenario: Saved model is no longer compatible

- **WHEN** a previously saved model fails the current compatibility check
- **THEN** the system selects the best compatible alternative and informs the user

#### Scenario: No local model fits

- **WHEN** no local model is compatible with the device
- **THEN** the app reports that local translation is unavailable and offers LibreTranslate

### Requirement: Local model preparation and reuse

The system SHALL prepare the selected local model before first use, expose download and initialization progress, allow cancellation, and reuse the prepared or cached model for later translations. A failed preparation SHALL offer retry, a compatible alternative, or LibreTranslate without losing the current card.

#### Scenario: Model is prepared during onboarding

- **WHEN** the user chooses a local model during onboarding
- **THEN** preparation starts there and progress is visible before the first card can be added

#### Scenario: Preparation is cancelled

- **WHEN** the user cancels local model preparation
- **THEN** preparation stops and the user can choose another engine without losing onboarding progress

#### Scenario: Cached model is reused

- **WHEN** the selected model was prepared in an earlier session
- **THEN** translation reuses it without a full download

#### Scenario: Preparation fails

- **WHEN** the selected model cannot be downloaded or initialized
- **THEN** the failure is explained and the user can retry, choose a compatible model, or switch to LibreTranslate

### Requirement: Model download consent

The system SHALL require explicit confirmation before downloading a local model that is not cached, showing the estimated size and offering LibreTranslate and manual entry as alternatives. The onboarding or Settings selection itself MAY serve as that confirmation. A model that is missing after cache eviction SHALL prompt again.

#### Scenario: First card needs a download

- **WHEN** the selected local model is not cached and the user requests a translation
- **THEN** the app shows the estimated download and asks for consent before downloading

#### Scenario: Cached model does not prompt

- **WHEN** the selected local model is already cached
- **THEN** translation proceeds without another download prompt

#### Scenario: Evicted model prompts again

- **WHEN** a previously cached model is no longer present
- **THEN** the app asks for consent again before downloading it

### Requirement: Local model cache management

The system SHALL show whether the selected local model is cached, its approximate size, and the origin's storage usage. The user SHALL be able to delete cached model files and download them again without deleting cards, attempts, or settings.

#### Scenario: Cached model is listed

- **WHEN** the selected model is cached
- **THEN** Settings shows its cached status and approximate size

#### Scenario: Model files are deleted

- **WHEN** the user deletes cached model files
- **THEN** only translation model files are removed and notebook data remains intact

#### Scenario: Deleted model can be restored

- **WHEN** the user prepares a deleted model again
- **THEN** the model downloads and becomes available for translation

### Requirement: Translation engine choice

The system SHALL let the user choose local translation, LibreTranslate, or manual translation. The choice SHALL persist across sessions and default to local for existing installations. Add Card MAY override the mode for one card without changing the persisted choice. Remote translation SHALL be used only after explicit selection. Manual mode SHALL NOT prepare a local model or call a remote endpoint.

#### Scenario: Local engine is selected

- **WHEN** the user selects local translation in Settings
- **THEN** subsequent translations use the selected local model

#### Scenario: Remote engine is selected

- **WHEN** the user explicitly selects LibreTranslate in Settings
- **THEN** subsequent translations are sent only to the configured LibreTranslate endpoint

#### Scenario: Manual engine is selected

- **WHEN** the user selects manual translation in Settings
- **THEN** subsequent cards require the learner to enter the translation and no model is loaded or endpoint called

#### Scenario: Existing installation keeps local default

- **WHEN** an existing user opens the app after this change without a saved engine choice
- **THEN** local translation remains selected

#### Scenario: Per-card override does not persist

- **WHEN** the user selects a different mode in Add Card
- **THEN** that mode applies only to the current card and the persisted Settings engine does not change

#### Scenario: The next card starts from Settings

- **WHEN** the user opens Add Card again after a per-card override
- **THEN** the selected mode matches the persisted Settings engine

### Requirement: LibreTranslate configuration

The system SHALL send English text to the configured LibreTranslate-compatible endpoint using the fixed Russian target language, optional API key, and a bounded timeout. The default endpoint SHALL be `https://libretranslate.com/translate`, legacy bare official URLs SHALL be normalized, and custom endpoints SHALL remain unchanged. Endpoint, network, CORS, authentication, and rate-limit failures SHALL be surfaced without silently switching providers.

#### Scenario: Remote translation succeeds

- **WHEN** LibreTranslate is selected and the endpoint returns a translation
- **THEN** the returned Russian translation is shown and remains editable

#### Scenario: Remote translation fails

- **WHEN** the endpoint is unreachable, rejects the request, or times out
- **THEN** the failure is explained and the user can enter a translation manually or change the engine

#### Scenario: Custom endpoint is configured

- **WHEN** the user provides a custom endpoint URL and optional API key
- **THEN** requests use that endpoint and key without exposing the key in the interface after saving

#### Scenario: Offline with remote engine

- **WHEN** the device is offline and LibreTranslate is selected
- **THEN** translation fails with an offline explanation and manual entry remains available

#### Scenario: New default endpoint includes the API path

- **WHEN** the app uses the default remote configuration
- **THEN** the endpoint is `https://libretranslate.com/translate` and requests are not sent to a duplicated `/translate` path

#### Scenario: Legacy default endpoint is normalized

- **WHEN** an existing installation or snapshot stores the bare `https://libretranslate.com` official URL
- **THEN** reading the settings exposes `https://libretranslate.com/translate`

#### Scenario: Custom endpoint is preserved

- **WHEN** an existing installation or snapshot stores a custom remote endpoint
- **THEN** normalization keeps that endpoint unchanged and does not append the official host

### Requirement: Translation engine diagnostics

The system SHALL show the detected translation capabilities and the reason for the current model's compatibility or fallback in Settings, using user-understandable language rather than raw browser errors.

#### Scenario: Compatibility details are available

- **WHEN** the user opens translation settings
- **THEN** the current backend, model, and compatibility summary are visible

#### Scenario: Fallback is explained

- **WHEN** the selected backend is unavailable and a fallback is used
- **THEN** Settings explains which backend was selected and why

### Requirement: Shared translation setup

The system SHALL present the same translation setup choices and behavior during onboarding and in Settings. Both entry points SHALL offer local model, LibreTranslate, and manual modes, apply the same validation, consent, preparation, cancellation, retry, and failure recovery, and use the same wording for equivalent states. The first-run variant MAY be more compact and omit cache, deletion, and diagnostic controls that are not needed during onboarding.

#### Scenario: Same modes are offered

- **WHEN** the user configures translation during onboarding or in Settings
- **THEN** local model, LibreTranslate, and manual are available in both places

#### Scenario: First run hides advanced controls

- **WHEN** translation setup is shown during onboarding
- **THEN** cache size, cache deletion, and diagnostic controls are not shown

#### Scenario: Recovery matches in both places

- **WHEN** a local model is incompatible or preparation fails in either entry point
- **THEN** the same explanation and the same retry, alternate-model, remote, and manual recovery options are offered

#### Scenario: Setup state does not drift

- **WHEN** the user changes the engine, model, endpoint, or key in one entry point
- **THEN** the other entry point reflects the persisted choice and its readiness on its next render

### Requirement: Local model language coverage

The catalog SHALL distinguish fixed-pair, multilingual, and unknown language coverage and SHALL record only language pairs that have been verified. A multilingual model SHALL NOT be described as supporting every language or an untested pair.

#### Scenario: Fixed-pair coverage is labeled

- **WHEN** the user views a fixed-pair English → Russian model
- **THEN** its coverage is labeled as English → Russian only

#### Scenario: Multilingual coverage stays explicit

- **WHEN** the user views a multilingual model whose app integration is verified only for English → Russian
- **THEN** its coverage names the tested pair without claiming support for untested pairs

#### Scenario: Unknown coverage is not guessed

- **WHEN** a catalog entry has no verified language metadata
- **THEN** the interface reports that coverage is not specified instead of inferring a language pair

### Requirement: Local model choice guidance

The system SHALL explain the practical tradeoff between compact fixed-pair models and larger multilingual models so the user can choose intentionally. Guidance SHALL NOT present the compact model as a silent replacement for the saved or automatic default.

#### Scenario: Fixed-pair guidance is shown

- **WHEN** a compatible fixed-pair model is listed
- **THEN** the interface explains that it is compact and limited to its tested pair

#### Scenario: Multilingual guidance is shown

- **WHEN** a compatible multilingual model is listed
- **THEN** the interface explains its broader capability, larger footprint, and slower resource needs without claiming untested coverage

#### Scenario: Default choice is preserved

- **WHEN** the user has not chosen the compact model
- **THEN** automatic selection keeps the existing higher-quality default on compatible devices

#### Scenario: Compact model is an explicit choice

- **WHEN** the compact fixed-pair model is compatible
- **THEN** the user can select and prepare it without changing the selected model on other devices or notebooks

### Requirement: Local model pipeline execution

The system SHALL load each catalog model with its declared pipeline task and SHALL invoke it with the input and output handling that task requires. Selecting a supported model SHALL produce a translation without requiring the user to manage model families or worker internals.

#### Scenario: Translation-pipeline model runs

- **WHEN** a fixed-pair model declared for the translation pipeline is prepared and used
- **THEN** the worker loads that pipeline, sends the English word, and returns its translation text

#### Scenario: Text-generation model still runs

- **WHEN** a multilingual chat-style model is prepared and used
- **THEN** the worker keeps using the existing chat prompt and generated-text extraction

#### Scenario: Unexpected output is explained

- **WHEN** a model returns no usable translation text for its declared pipeline
- **THEN** the translation fails with an actionable error and keeps manual recovery available
