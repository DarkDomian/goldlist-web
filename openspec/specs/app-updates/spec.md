# app-updates Specification

## Purpose
Keeps installed copies of the app current through visible, user-controlled updates that never interrupt active work or discard notebook data.

## Requirements

### Requirement: Version visibility

The system SHALL expose the running app version from build metadata and the available installed-app version when an update is waiting. Both versions SHALL be shown in Settings without requiring a reload.

#### Scenario: Current version is shown

- **WHEN** the user opens Settings
- **THEN** the running version is displayed

#### Scenario: Available version is shown

- **WHEN** a newer service worker and build metadata are waiting
- **THEN** Settings displays the available version alongside the running version

### Requirement: Automatic update checks

The system SHALL check for a newer installed app at launch and at least every six hours while the app remains open. Checks SHALL occur only while the browser reports a network connection and SHALL retry after connectivity returns.

#### Scenario: Launch check runs

- **WHEN** the installed app starts online
- **THEN** it checks for an update without blocking the interface

#### Scenario: Periodic check runs

- **WHEN** the app stays open for six hours while online
- **THEN** it checks again for an update

#### Scenario: Offline launch defers check

- **WHEN** the app starts offline
- **THEN** no update request is made and the check resumes after connectivity returns

### Requirement: User-controlled update activation

When an update is available, the system SHALL prompt the user with the current and available versions and options to update now or later. Later SHALL defer activation until the next app launch or a later manual check. The system SHALL NOT reload the app automatically.

#### Scenario: Update now is chosen

- **WHEN** the user chooses to update now
- **THEN** the waiting version activates and the app reloads once into the new version

#### Scenario: Later is chosen

- **WHEN** the user chooses later
- **THEN** the app keeps running the current version and does not prompt again during that session

#### Scenario: Update is available on next launch

- **WHEN** the user previously chose later and launches the app again
- **THEN** the waiting update is offered again

### Requirement: Update prompt does not interrupt active work

The system SHALL defer showing an update prompt while the user is adding a card, editing a translation, or answering a distillation prompt. The prompt SHALL appear after the active interaction finishes or when the user returns to an idle screen.

#### Scenario: Prompt waits for add-card flow

- **WHEN** an update becomes available while the add-card dialog is open
- **THEN** the prompt is not shown until the dialog closes

#### Scenario: Prompt waits for distillation answer

- **WHEN** an update becomes available while a distillation answer is being entered
- **THEN** the prompt is not shown until the answer is submitted or abandoned

### Requirement: Safe update activation

The system SHALL preserve cards, examples, attempts, settings, and translation model caches when an update activates. If activation fails or the update cannot reload, the app SHALL keep the previous version usable and report the failure.

#### Scenario: Notebook survives update

- **WHEN** the app updates to a new version
- **THEN** previously stored cards, examples, attempts, and settings remain available

#### Scenario: Activation failure keeps current version

- **WHEN** the waiting version cannot activate or the reload fails
- **THEN** the current version remains usable and the failure is reported

#### Scenario: Update retry is possible

- **WHEN** a previous update attempt failed
- **THEN** the user can retry the update from the prompt or Settings

### Requirement: Manual update check

Settings SHALL provide a manual check for updates and SHALL report whether the app is current, an update is available, or the check could not complete.

#### Scenario: App is current

- **WHEN** the user checks for updates and no newer version exists
- **THEN** Settings reports that the app is up to date

#### Scenario: Manual check finds an update

- **WHEN** the user checks for updates and a newer version exists
- **THEN** Settings offers the same update action as the prompt

#### Scenario: Manual check fails

- **WHEN** the update check cannot reach the server
- **THEN** Settings reports the failure without changing the running app

### Requirement: Background update check failures are quiet

The system SHALL NOT show an error prompt when a background update check fails. Manual checks SHALL report their own failure.

#### Scenario: Background failure is silent

- **WHEN** an automatic update check fails
- **THEN** no update error is shown and the app continues normally
