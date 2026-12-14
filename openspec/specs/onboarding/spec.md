# onboarding Specification

## Purpose
Introduces the GoldList method on first launch and confirms the fixed Russian-to-English learning setup and translation engine before the user starts adding cards.

## Requirements

### Requirement: First-launch detection

The app SHALL route a user with `onboardingCompleted = false` to the onboarding flow and a user with `onboardingCompleted = true` to the Current Day view.

#### Scenario: New user sees onboarding

- **WHEN** the app starts and `onboardingCompleted` is `false`
- **THEN** the onboarding flow is shown before any other screen

#### Scenario: Returning user skips onboarding

- **WHEN** the app starts and `onboardingCompleted` is `true`
- **THEN** the app opens the Current Day view without showing onboarding

### Requirement: Preset language pair

The onboarding flow SHALL display Russian as the native language and English as the target language, and SHALL NOT offer language selection or language editing.

#### Scenario: Language pair is shown read-only

- **WHEN** the user views onboarding
- **THEN** Russian is shown as native and English as target with no controls to change either value

#### Scenario: No language selection step

- **WHEN** the user moves through onboarding
- **THEN** no step asks the user to choose a language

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

### Requirement: One-time intro

After onboarding is completed, the app SHALL NOT show the intro again during normal use.

#### Scenario: Intro does not repeat

- **WHEN** a user who completed onboarding starts the app again
- **THEN** the intro is not shown and Current Day is displayed

### Requirement: GoldList method explanation

The onboarding flow SHALL briefly explain the add, rest, distill, and learn-or-let-go cycle before the user adds a first card.

#### Scenario: Method is explained

- **WHEN** the user starts onboarding
- **THEN** a short explanation of the GoldList method is shown before the confirmation step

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
