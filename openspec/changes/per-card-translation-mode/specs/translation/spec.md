# Spec Delta

## ADDED Requirements

### Requirement: Per-card translation mode selection

Add Card SHALL offer Local model, LibreTranslate, and Manual as the translation mode for the card being created, starting from the persisted Settings mode. A change SHALL apply only to the current card and SHALL NOT change the persisted Settings default or any later card.

#### Scenario: Selector starts from Settings

- **WHEN** the user opens Add Card
- **THEN** the selected mode matches the persisted Settings translation mode

#### Scenario: Override is scoped to the card

- **WHEN** the user chooses a different mode for the current card and saves it
- **THEN** the card is translated with that mode, while the Settings mode and the next Add Card session keep the persisted default

#### Scenario: Mode change preserves the word and examples

- **WHEN** the user changes the card mode after entering a word or selecting examples
- **THEN** the word, selected examples, and example candidates remain available

#### Scenario: Mode change invalidates a generated translation

- **WHEN** the user changes the card mode after an automatic translation was generated
- **THEN** that generated translation is no longer shown as the current result

#### Scenario: User-entered translation is preserved

- **WHEN** the user changes the card mode after typing or editing a translation
- **THEN** the typed text remains editable

#### Scenario: Mode cannot change during work

- **WHEN** a translation, preparation, or save is in progress
- **THEN** the mode selector is disabled

#### Scenario: Selected mode is the only provider used

- **WHEN** a card mode is selected and translation is requested
- **THEN** only that mode's provider is used, and a failure does not silently switch to another provider

### Requirement: Per-card remote API availability

If LibreTranslate is selected for the card but the persisted endpoint is missing or invalid, the app SHALL explain the problem, link to the translation section in Settings, and keep the card usable in manual mode. Add Card SHALL NOT configure an endpoint or API key.

#### Scenario: Invalid remote endpoint falls back to manual

- **WHEN** the user selects LibreTranslate for a card and the persisted endpoint is not a usable URL
- **THEN** no remote request is made, the problem is explained, and the card remains usable with a manual translation

#### Scenario: Settings link is offered

- **WHEN** the remote endpoint problem is shown in Add Card
- **THEN** the interface offers a link to the translation section in Settings

#### Scenario: Add Card does not configure the API

- **WHEN** the user selects LibreTranslate for a card
- **THEN** Add Card uses the persisted endpoint and session key without offering endpoint or key configuration

## MODIFIED Requirements

### Requirement: Automatic translation on card creation

The system SHALL generate a Russian translation from the submitted English word or phrase using the translation mode selected for that card before the card is finalized when Local model or LibreTranslate mode is selected for it. It SHALL NOT generate a translation when Manual mode is selected for the card.

#### Scenario: Translation is generated

- **WHEN** the user submits a valid English word and automatic translation is available
- **THEN** the card is populated with the generated Russian translation

#### Scenario: Translation can be edited after generation

- **WHEN** the generated translation is shown
- **THEN** the user can replace it before or after saving the card

#### Scenario: Manual mode skips generation

- **WHEN** the user submits a word while Manual mode is selected for the card
- **THEN** no automatic translation is generated

#### Scenario: Card mode selects the provider

- **WHEN** the user chooses a translation mode that differs from the persisted Settings mode
- **THEN** generation uses the card mode and the persisted Settings mode is unchanged

### Requirement: Translation failure fallback

If the translation mode selected for the card fails to load or translate, the system SHALL report the failure and allow the user to enter the Russian translation manually without losing the card. The app SHALL offer retry and an explicit alternative mode for that card without changing the persisted Settings default.

#### Scenario: Model failure allows manual entry

- **WHEN** the translation model fails to load
- **THEN** the user can enter a Russian translation manually and still create the card

#### Scenario: Engine failure allows manual entry

- **WHEN** the selected translation mode fails
- **THEN** the user can enter a Russian translation manually and still create the card

#### Scenario: Translation failure is visible

- **WHEN** translation fails
- **THEN** the interface communicates the failure rather than silently leaving the translation empty

#### Scenario: User can recover without losing the word

- **WHEN** the user chooses to retry or switch modes after a failure
- **THEN** the entered English word remains available for the new attempt

#### Scenario: Recovery does not change Settings

- **WHEN** the user chooses LibreTranslate, Manual, or retry from the Add Card failure state
- **THEN** only the current card mode changes and the persisted Settings mode remains the same

#### Scenario: Recovery keeps selected examples

- **WHEN** the user switches modes or retries after a failure
- **THEN** the examples already selected for the card remain selected

### Requirement: Manual translation mode

The system SHALL provide an explicit manual translation mode in which the learner supplies the Russian translation. In manual mode the app SHALL NOT start a translation worker, load a local model, or call a translation endpoint. Add Card SHALL present an empty editable translation field and SHALL require it to be filled before saving. Example lookup MAY still follow the configured example mode.

#### Scenario: Translation field starts empty

- **WHEN** the user adds a word while Manual mode is selected for the card
- **THEN** no translation is generated and the Russian translation field is empty and editable

#### Scenario: No translation request is made

- **WHEN** the user submits a word in Manual mode
- **THEN** the app does not load a local model or contact a translation endpoint

#### Scenario: Manual translation is required

- **WHEN** the user tries to save a card in Manual mode without a translation
- **THEN** the app asks for a translation and does not save the card

#### Scenario: Per-card manual mode leaves Settings unchanged

- **WHEN** the user selects Manual only for the current card
- **THEN** the translation is entered by hand and the persisted Settings mode is unchanged
