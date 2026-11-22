# Proposal

## Why

Translation mode is currently a single Settings-level choice, so a learner who normally uses one provider cannot handle a single word differently without changing the default for every later card. The default remote endpoint also stops at the host name even though the documented LibreTranslate API path is `/translate`, which makes the stored default ambiguous and inconsistent with the request the app actually sends.

## What Changes

- Add a per-card translation mode selector to Add Card with Local model, LibreTranslate, and Manual choices.
- Start each Add Card session from the persisted Settings mode, and apply any change only to the card being created; Settings and later cards keep their saved default.
- Preserve the entered word and examples when the card mode changes, invalidate an automatically generated translation so it is not attributed to a different provider, and disable mode switching during an active translation or preparation.
- Route local consent, download, retry, and failure recovery through the selected card mode. Recovery actions such as "Use LibreTranslate" or "Enter manually" change only the card mode and never write Settings.
- When the remote API is selected but the configured endpoint is missing or invalid, explain the problem, link to the translation section in Settings, and keep the card usable in manual mode.
- Keep the card mode out of the card record and snapshots because it only affects translation performed while the card is being created.
- Change the default LibreTranslate endpoint to `https://libretranslate.com/translate`, show that value as the default and placeholder, and normalize the legacy bare official URL to the new default on read. Custom endpoints stay untouched, and the client continues to avoid duplicating a `/translate` suffix.
- No Dexie version bump and no change to existing cards, examples, attempts, or snapshots beyond settings normalization.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `translation`: card creation uses the mode selected for the current card, with session-scoped override, stale-translation handling, and per-card recovery.
- `translation-engine`: the persisted engine remains the default rather than being overwritten by Add Card, and the LibreTranslate default endpoint and legacy normalization change.

## Impact

- Add Card dialog state, translation actions, consent dialog, recovery controls, and mode selector UI.
- Translation manager configuration lifecycle while Add Card is open, including restoring the persisted Settings configuration after the dialog closes.
- Default settings constant, settings normalization, translation setup placeholder, and LibreTranslate URL handling.
- Focused Add Card, settings, translation setup, translation manager, and E2E coverage; relevant onboarding and offline flows remain valid.
