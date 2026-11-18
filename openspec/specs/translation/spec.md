# translation Specification

## Purpose
Provides English-to-Russian translation for card creation using a user-selected local model or LibreTranslate, while keeping local translation the default.

## Requirements

### Requirement: Automatic translation on card creation

The system SHALL generate a Russian translation from the submitted English word or phrase using the configured translation engine before the card is finalized when local or LibreTranslate mode is selected. It SHALL NOT generate a translation in manual mode.

#### Scenario: Translation is generated

- **WHEN** the user submits a valid English word and automatic translation is available
- **THEN** the card is populated with the generated Russian translation

#### Scenario: Translation can be edited after generation

- **WHEN** the generated translation is shown
- **THEN** the user can replace it before or after saving the card

#### Scenario: Manual mode skips generation

- **WHEN** the user submits a word while manual mode is selected
- **THEN** no automatic translation is generated

### Requirement: Translation progress feedback

The system SHALL expose one shared translation status to all translation consumers. The status SHALL represent queued, downloading with aggregate progress, initializing, ready, translating, and error states, SHALL be identical for concurrent consumers, and SHALL display the percentage above the progress bar rather than in the status summary. Remote translation SHALL use the same status phases without download progress.

#### Scenario: First translation shows progress

- **WHEN** the first translation requires a model download
- **THEN** all translation consumers see the same queued, downloading, and initializing status

#### Scenario: Concurrent requests share one status

- **WHEN** more than one translation is requested while the model is loading
- **THEN** the interface shows one shared progress display instead of competing per-request displays

#### Scenario: Aggregate progress is shown above the bar

- **WHEN** the model download reports progress
- **THEN** the percentage appears above the progress bar and the summary describes the current phase

#### Scenario: WebGPU fallback uses the same status

- **WHEN** the model falls back from WebGPU to WASM
- **THEN** the fallback is reflected in the same shared status without resetting the user's view

#### Scenario: Remote translation uses shared status

- **WHEN** LibreTranslate is translating
- **THEN** consumers see the shared translating status without a model download percentage

#### Scenario: Failure reaches every consumer

- **WHEN** model loading, remote translation, or translation fails
- **THEN** the shared status reports the error to every waiting consumer

#### Scenario: Ready status replaces progress

- **WHEN** translation finishes
- **THEN** the shared status reports ready and the progress display is cleared

### Requirement: Translation failure fallback

If the selected engine fails to load or translate, the system SHALL report the failure and allow the user to enter the Russian translation manually without losing the card. The app SHALL also offer a way to change the engine or retry.

#### Scenario: Model failure allows manual entry

- **WHEN** the translation model fails to load
- **THEN** the user can enter a Russian translation manually and still create the card

#### Scenario: Engine failure allows manual entry

- **WHEN** the selected translation engine fails
- **THEN** the user can enter a Russian translation manually and still create the card

#### Scenario: Translation failure is visible

- **WHEN** translation fails
- **THEN** the interface communicates the failure rather than silently leaving the translation empty

#### Scenario: User can recover without losing the word

- **WHEN** the user chooses to retry or switch engines after a failure
- **THEN** the entered English word remains available for the new attempt

### Requirement: Translation input constraints

The system SHALL translate only English input from the fixed target language and SHALL produce Russian output for the fixed native language.

#### Scenario: Fixed language pair is used

- **WHEN** a translation is requested
- **THEN** the source language is English and the output language is Russian with no user choice of pair

### Requirement: Explicit translation data handling

The system SHALL process translation locally by default and SHALL send submitted text to a remote translation endpoint only when the user has explicitly selected that engine. The app SHALL NOT silently switch to a remote provider or send other notebook data for translation. Manual mode SHALL send no translation text to any endpoint.

#### Scenario: Default translation stays local

- **WHEN** the user has not selected a remote engine
- **THEN** the submitted word is processed locally without a translation server request

#### Scenario: Remote engine is explicit

- **WHEN** the user has selected LibreTranslate
- **THEN** only the submitted English text is sent to the configured endpoint

#### Scenario: No silent provider switch

- **WHEN** the selected local model fails
- **THEN** the app does not send the text to a remote service without the user's choice

#### Scenario: Manual mode sends no translation text

- **WHEN** manual mode is selected and the user adds a word
- **THEN** no translation text is sent to any translation endpoint

### Requirement: Prepared translation model reuse

The system SHALL use a model prepared during onboarding or cached from an earlier session without requiring a full reload for later translations. It SHALL prepare a model only when the local engine is selected or the user requests preparation.

#### Scenario: Prepared model is reused

- **WHEN** a local model was prepared earlier and the local engine is selected
- **THEN** subsequent translations reuse it

#### Scenario: Remote engine does not load a local model

- **WHEN** LibreTranslate is selected
- **THEN** selecting or using translation does not download a local model

#### Scenario: Manual engine does not load a local model

- **WHEN** manual mode is selected
- **THEN** adding a word does not prepare, download, or load a local model

### Requirement: Manual translation mode

The system SHALL provide an explicit manual translation mode in which the learner supplies the Russian translation. In manual mode the app SHALL NOT start a translation worker, load a local model, or call a translation endpoint. Add Card SHALL present an empty editable translation field and SHALL require it to be filled before saving. Example lookup MAY still follow the configured example mode.

#### Scenario: Translation field starts empty

- **WHEN** the user adds a word while manual mode is selected
- **THEN** no translation is generated and the Russian translation field is empty and editable

#### Scenario: No translation request is made

- **WHEN** the user submits a word in manual mode
- **THEN** the app does not load a local model or contact a translation endpoint

#### Scenario: Manual translation is required

- **WHEN** the user tries to save a card in manual mode without a translation
- **THEN** the app asks for a translation and does not save the card
