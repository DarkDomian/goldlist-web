# Spec Delta

## MODIFIED Requirements

### Requirement: Translation engine settings

Settings SHALL use the shared translation setup to let the user switch between local translation, LibreTranslate, and manual translation, apply the change to subsequent translations, and persist the choice. The section SHALL state that remote translation sends the submitted word to the configured endpoint and that manual mode makes no translation request.

#### Scenario: Engine can be changed

- **WHEN** the user selects a different translation engine in Settings
- **THEN** subsequent translations use the new engine

#### Scenario: Engine choice persists

- **WHEN** the user reloads the app after changing the translation engine
- **THEN** the selected engine remains active

#### Scenario: Remote engine privacy is explained

- **WHEN** LibreTranslate is selected in Settings
- **THEN** the interface explains that submitted words are sent to that endpoint

#### Scenario: Manual mode is explained

- **WHEN** manual translation is selected in Settings
- **THEN** the interface explains that the learner enters each translation and no model or endpoint is used

### Requirement: Local model settings

When local translation is selected, Settings SHALL show the local model catalog with compatibility status and let the user choose a compatible model. It SHALL show the selected model's backend, cached status, approximate size, and allow deleting cached model files or preparing the model again. These controls SHALL be hidden in manual mode and SHALL use the same setup component as onboarding.

#### Scenario: Compatible models are selectable

- **WHEN** the user views local model settings
- **THEN** compatible models can be selected and incompatible models are disabled with a reason

#### Scenario: Cache can be removed

- **WHEN** the user deletes cached model files in Settings
- **THEN** notebook data remains and the model shows as not cached

#### Scenario: Model can be prepared from Settings

- **WHEN** the user prepares a local model from Settings
- **THEN** download and initialization progress are visible there

#### Scenario: Changing model asks before download

- **WHEN** the user selects a local model that is not cached
- **THEN** Settings shows the estimated size and asks for confirmation before downloading

#### Scenario: Incompatible model keeps the previous engine

- **WHEN** the user tries to select an incompatible model
- **THEN** the model remains disabled with the device reason and the previous engine stays active

#### Scenario: Manual mode hides model controls

- **WHEN** manual translation is selected
- **THEN** local model choices, cache controls, and preparation actions are not shown

### Requirement: LibreTranslate settings

When LibreTranslate is selected, Settings SHALL let the user configure the endpoint URL and optional API key, and SHALL keep the API key out of the visible value after saving and out of exported snapshots. These fields SHALL be hidden in local and manual modes.

#### Scenario: Custom endpoint is saved

- **WHEN** the user saves a custom endpoint URL
- **THEN** later remote translations use that URL

#### Scenario: API key is masked

- **WHEN** an API key has been saved for the session
- **THEN** Settings does not display the key in clear text

#### Scenario: Key is excluded from export

- **WHEN** the user exports notebook data
- **THEN** the exported snapshot does not contain the LibreTranslate API key

#### Scenario: Remote fields are hidden elsewhere

- **WHEN** local or manual translation is selected
- **THEN** endpoint and API key fields are not shown
