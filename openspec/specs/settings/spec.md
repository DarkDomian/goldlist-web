# settings Specification

## Purpose
Lets users switch the interface theme, choose the translation engine and local model, manage translation cache and endpoint settings, and view the app version.

## Requirements

### Requirement: Theme switching

The Settings view SHALL be the only place where the user can choose a light, dark, or system theme. The choice SHALL apply immediately and persist across sessions. The system option SHALL follow `prefers-color-scheme` at runtime, including changes, and SHALL set the browser color scheme.

#### Scenario: Switch to dark theme

- **WHEN** the user selects the dark theme in Settings
- **THEN** the interface switches to dark immediately and remains dark after a reload

#### Scenario: Switch to light theme

- **WHEN** the user selects the light theme in Settings
- **THEN** the interface switches to light immediately and remains light after a reload

#### Scenario: System theme follows the device

- **WHEN** the user selects the system theme
- **THEN** the interface matches the device's current light or dark preference

#### Scenario: System theme updates live

- **WHEN** the device color preference changes while the system theme is selected
- **THEN** the interface updates without a reload

#### Scenario: Theme is not changed elsewhere

- **WHEN** the user is outside Settings
- **THEN** no theme-switching control is available

### Requirement: Default theme

A new installation SHALL start with the light theme unless the user chooses otherwise during onboarding.

#### Scenario: New user starts light

- **WHEN** onboarding completes without changing the theme
- **THEN** the app uses the light theme

### Requirement: App version display

The Settings view SHALL display the current app version read from build metadata.

#### Scenario: Version is shown

- **WHEN** the user opens Settings
- **THEN** the current app version is visible

### Requirement: Read-only language pair

The Settings view SHALL display Russian as the native language and English as the target language, and SHALL NOT allow changing them in this version.

#### Scenario: Languages are visible

- **WHEN** the user opens Settings
- **THEN** Russian and English are shown as the current native and target languages

#### Scenario: Languages cannot be edited

- **WHEN** the user interacts with the language fields
- **THEN** no editing or language-selection control is available

### Requirement: Settings route

The app SHALL expose Settings at `/settings`.

#### Scenario: Settings route opens

- **WHEN** the user navigates to `/settings`
- **THEN** the Settings view is displayed

### Requirement: Unsupported scheduling controls are absent

The Settings view SHALL NOT provide controls for the cutoff time, freeze duration, or language pair in this version.

#### Scenario: No cutoff or freeze controls

- **WHEN** the user opens Settings
- **THEN** no control exists for changing the cutoff time or freeze duration

### Requirement: Example selection mode

Settings SHALL let the user choose between automatic and manual example selection. The choice SHALL persist, default to automatic, and determine whether card creation uses the first relevant Tatoeba examples or opens the candidate picker.

#### Scenario: Automatic mode is the default

- **WHEN** the user has not changed the example selection setting
- **THEN** card creation uses automatic example selection

#### Scenario: Switching to manual mode

- **WHEN** the user selects manual example selection in Settings
- **THEN** card creation offers the Tatoeba candidate picker

#### Scenario: Example mode persists

- **WHEN** the user reloads the app after changing the example selection mode
- **THEN** the selected mode remains active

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

### Requirement: Translation diagnostics in Settings

Settings SHALL show the detected translation capabilities and the current engine, model, backend, and compatibility reason in user-understandable language.

#### Scenario: Capability summary is shown

- **WHEN** the user opens translation settings
- **THEN** the current backend and compatibility summary are visible

#### Scenario: Fallback reason is shown

- **WHEN** the app uses a fallback backend or model
- **THEN** Settings explains the reason
