# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
