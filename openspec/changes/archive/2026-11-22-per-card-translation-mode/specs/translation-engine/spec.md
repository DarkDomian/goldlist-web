# Spec Delta

## MODIFIED Requirements

### Requirement: Translation engine choice

The system SHALL let the user choose local translation, LibreTranslate, or manual translation. The choice SHALL apply to subsequent translations, persist across sessions, and default to local for installations that already completed onboarding. Add Card MAY override the mode for one card without changing the persisted choice. Remote translation SHALL be used only after the user explicitly selects it. Manual mode SHALL NOT prepare or load a local model and SHALL NOT send text to a remote endpoint.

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

The system SHALL send English text to the configured LibreTranslate-compatible endpoint using the fixed Russian target language, optional API key, and a bounded timeout. The default endpoint SHALL be `https://libretranslate.com/translate`, a persisted legacy bare official URL SHALL be normalized to that default, and custom endpoints SHALL remain unchanged. The system SHALL surface endpoint, network, CORS, authentication, and rate-limit failures and SHALL NOT silently send the text to a different translation provider.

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
