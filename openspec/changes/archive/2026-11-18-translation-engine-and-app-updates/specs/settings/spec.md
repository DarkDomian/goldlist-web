# Spec Delta

## ADDED Requirements

### Requirement: Translation engine settings

Settings SHALL let the user switch between local translation and LibreTranslate, apply the change to subsequent translations, and persist the choice. The section SHALL state that remote translation sends the submitted word to the configured endpoint.

#### Scenario: Engine can be changed

- **WHEN** the user selects a different translation engine in Settings
- **THEN** subsequent translations use the new engine

#### Scenario: Engine choice persists

- **WHEN** the user reloads the app after changing the translation engine
- **THEN** the selected engine remains active

#### Scenario: Remote engine privacy is explained

- **WHEN** LibreTranslate is selected in Settings
- **THEN** the interface explains that submitted words are sent to that endpoint

### Requirement: Local model settings

Settings SHALL show the local model catalog with compatibility status and let the user choose a compatible model. It SHALL show the selected model's backend, cached status, approximate size, and allow deleting cached model files or preparing the model again.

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

### Requirement: LibreTranslate settings

Settings SHALL let the user configure the LibreTranslate endpoint URL and optional API key, and SHALL keep the API key out of the visible value after saving and out of exported snapshots.

#### Scenario: Custom endpoint is saved

- **WHEN** the user saves a custom endpoint URL
- **THEN** later remote translations use that URL

#### Scenario: API key is masked

- **WHEN** an API key has been saved for the session
- **THEN** Settings does not display the key in clear text

#### Scenario: Key is excluded from export

- **WHEN** the user exports notebook data
- **THEN** the exported snapshot does not contain the LibreTranslate API key

### Requirement: Translation diagnostics in Settings

Settings SHALL show the detected translation capabilities and the current engine, model, backend, and compatibility reason in user-understandable language.

#### Scenario: Capability summary is shown

- **WHEN** the user opens translation settings
- **THEN** the current backend and compatibility summary are visible

#### Scenario: Fallback reason is shown

- **WHEN** the app uses a fallback backend or model
- **THEN** Settings explains the reason
