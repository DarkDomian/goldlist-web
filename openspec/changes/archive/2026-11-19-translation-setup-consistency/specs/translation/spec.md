# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
