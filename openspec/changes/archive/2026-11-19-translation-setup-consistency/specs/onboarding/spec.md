# Spec Delta

## MODIFIED Requirements

### Requirement: Default settings confirmation

The onboarding flow SHALL present the default 14-calendar-day freeze, midnight cutoff, current theme preference, and selected translation engine, and SHALL allow the user to confirm them before finishing. The theme preference SHALL be shown as Light, Dark, or System, and the translation engine SHALL be shown as Local, LibreTranslate, or Manual.

#### Scenario: Defaults are visible

- **WHEN** the user reaches the confirmation step
- **THEN** the flow shows a 14-day freeze, a 00:00 local cutoff, the current theme as Light, Dark, or System, and the selected translation engine

#### Scenario: Confirming defaults completes onboarding

- **WHEN** the user confirms the defaults and the selected translation setup is ready
- **THEN** the app persists `onboardingCompleted = true` and the translation choice, and navigates to the Current Day view

#### Scenario: Confirmation waits for setup

- **WHEN** local model preparation is still running
- **THEN** the flow does not complete onboarding until preparation succeeds or the user changes the setup

### Requirement: Translation setup choice

The onboarding flow SHALL present the shared translation setup used in Settings before the confirmation step, and SHALL offer local translation, LibreTranslate, and manual translation. Local SHALL be selected by default, the flow SHALL show which local models are compatible, and it SHALL NOT offer an incompatible model as the default. The onboarding variant MAY hide cache management and diagnostics.

#### Scenario: User chooses local translation

- **WHEN** the user selects local translation during onboarding
- **THEN** the best compatible local model is selected and the flow continues to model preparation

#### Scenario: User chooses LibreTranslate

- **WHEN** the user selects LibreTranslate during onboarding
- **THEN** the flow explains that submitted words will be sent to the endpoint and does not download a local model

#### Scenario: User chooses manual translation

- **WHEN** the user selects manual translation during onboarding
- **THEN** the flow explains that no model or endpoint is used and onboarding can finish without preparation

#### Scenario: No compatible local model

- **WHEN** no local model can run on the device
- **THEN** the flow marks local translation unavailable and offers LibreTranslate and manual translation

#### Scenario: Shared setup is recognizable

- **WHEN** the user revisits translation settings after onboarding
- **THEN** the same engine and model choices and the same validation and recovery messages are shown

### Requirement: Onboarding local model preparation

When local translation is selected, onboarding SHALL prepare the selected model before onboarding completes, show download and initialization progress, and let the user cancel, retry, choose another compatible model, switch to LibreTranslate, or switch to manual. Manual and remote modes SHALL complete without preparing a model.

#### Scenario: Preparation completes before first card

- **WHEN** local model preparation succeeds
- **THEN** onboarding can finish and the first card can be translated without waiting for a new download

#### Scenario: Preparation is cancelled

- **WHEN** the user cancels preparation
- **THEN** unfinished onboarding remains usable and the user can choose another engine

#### Scenario: Preparation fails

- **WHEN** model preparation fails
- **THEN** the flow explains the failure and offers retry, another compatible model, LibreTranslate, or manual translation

#### Scenario: Manual mode skips preparation

- **WHEN** the user completes onboarding in manual mode
- **THEN** no model is downloaded or loaded
