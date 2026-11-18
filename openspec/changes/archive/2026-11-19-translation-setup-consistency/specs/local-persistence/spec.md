# Spec Delta

## MODIFIED Requirements

### Requirement: No server-side user data

The system SHALL NOT require an account and SHALL NOT send stored cards, translations, attempts, settings, or other notebook data to a server. Submitted translation text SHALL be sent to a remote endpoint only when the user explicitly selects LibreTranslate, and manual mode SHALL send no translation text at all.

#### Scenario: No account is needed

- **WHEN** the user starts the app
- **THEN** no sign-in or account creation is required

#### Scenario: User data stays local

- **WHEN** the app stores or reads notebook data
- **THEN** that data is handled locally in the browser

#### Scenario: Only explicitly submitted text leaves the device

- **WHEN** LibreTranslate is selected and the user requests a translation
- **THEN** only the submitted English text is sent to the configured endpoint

#### Scenario: Local engine sends nothing

- **WHEN** the local engine is selected
- **THEN** no notebook data or submitted text is sent to a translation server

#### Scenario: Manual mode sends nothing

- **WHEN** manual translation is selected
- **THEN** no translation text is sent to a translation server and no model is loaded
