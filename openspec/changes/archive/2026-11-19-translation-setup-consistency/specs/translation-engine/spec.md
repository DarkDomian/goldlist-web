# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Translation engine choice

The system SHALL let the user choose local translation, LibreTranslate, or manual translation. The choice SHALL apply to subsequent translations, persist across sessions, and default to local for installations that already completed onboarding. Remote translation SHALL be used only after the user explicitly selects it. Manual mode SHALL NOT prepare or load a local model and SHALL NOT send text to a remote endpoint.

#### Scenario: Local engine is selected

- **WHEN** the user selects local translation
- **THEN** subsequent translations use the selected local model

#### Scenario: Remote engine is selected

- **WHEN** the user explicitly selects LibreTranslate
- **THEN** subsequent translations are sent only to the configured LibreTranslate endpoint

#### Scenario: Manual engine is selected

- **WHEN** the user selects manual translation
- **THEN** subsequent cards require the learner to enter the translation and no model is loaded or endpoint called

#### Scenario: Existing installation keeps local default

- **WHEN** an existing user opens the app after this change without a saved engine choice
- **THEN** local translation remains selected
