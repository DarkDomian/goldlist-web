# Spec Delta

## MODIFIED Requirements

### Requirement: Offline core flows

After the first successful load, the system SHALL allow adding cards, viewing Current Day, processing cutoffs, distilling, viewing the Archive, and changing settings without a network connection. Translation SHALL remain available offline when the local engine and its model are available; remote translation and Tatoeba examples MAY be unavailable offline.

#### Scenario: Core flow works offline

- **WHEN** the device is offline and the app has loaded before
- **THEN** core flows remain available and local data is usable

#### Scenario: Local translation works offline

- **WHEN** the device is offline, the local engine is selected, and its model is cached
- **THEN** translation remains available

#### Scenario: Remote translation is unavailable offline

- **WHEN** the device is offline and LibreTranslate is selected
- **THEN** remote translation is unavailable but manual entry and all notebook flows still work

#### Scenario: Tatoeba is the only network dependency

- **WHEN** the device is offline with the local engine selected
- **THEN** example fetching is the only optional network dependency and translation, scheduling, distillation, and archive behavior still work

### Requirement: No server-side user data

The system SHALL NOT require an account and SHALL NOT send stored cards, translations, attempts, settings, or other notebook data to a server. Submitted translation text SHALL be sent to a remote endpoint only when the user explicitly selects LibreTranslate.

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
