# Design

## Context

See `proposal.md` for motivation. Current constraints from the code:

- `OnboardingPage` owns its own catalog loading, engine/model drafts, preparation, cancellation, and error state.
- `SettingsPage` owns a second copy of catalog loading, preparation info, capabilities, pending-download consent, endpoint/key drafts, connection testing, and notices.
- Both render nearly identical model lists and progress, but only Settings exposes cache management, diagnostics, and endpoint testing.
- `TranslationEngine` is `"local" | "libre"`. `TranslationManager.configure` forwards the same config to both providers, and `prepare`/`translate` assume local or remote.
- Add Card always calls `translation.translate()` unless a duplicate is found, so a manual mode needs an explicit bypass.
- Existing databases and snapshots contain only `local`/`libre`; missing or unknown values already normalize to local.

## Goals / Non-Goals

**Goals:**

- One component and one state model for translation setup, consumed by onboarding and Settings.
- Identical validation, consent, preparation, cancellation, retry, and recovery in both places.
- A persisted `manual` mode that performs no model load and no translation request.
- No database schema bump and no breakage for existing settings or snapshots.

**Non-Goals:**

- Per-card engine overrides.
- Configurable remote API contracts, renaming LibreTranslate, multiple endpoints.
- Language-pair selection, model-coverage summaries, download resumption, and the interactive tour.
- Changing the build/version/update system.

## Decisions

### 1. One shared feature module

Create `src/features/translation/` with:

- `TranslationSetup.tsx` — presentation only. Props: `variant: "onboarding" | "settings"`, the hook result, and optional heading id.
- `useTranslationSetup.ts` — catalog, capabilities, preparation info, pending consent, drafts, actions, readiness, errors, and notices.
- `translationSetupTypes.ts` — shared draft/readiness/persistence types if the hook surface grows.

`OnboardingPage` keeps the intro and confirmation steps but renders the shared section for its translation step. `SettingsPage` renders the same section inside its existing `Translation` `<section>`.

Rationale: a shared feature directory keeps UI and state together without coupling them to either route. Alternatives considered: a generic form library (overkill), or a `ui/` component with business logic passed in (would duplicate the logic). This module is the single owner.

### 2. Persistence adapter, not two state models

The hook accepts:

```ts
type TranslationSetupPersistence =
  | { mode: "immediate"; save: (patch: TranslationSetupPatch) => Promise<void> }
  | { mode: "deferred" };
```

- **Immediate (Settings):** each engine/model/URL change is persisted through `updateSettings`. The hook applies the change optimistically, then syncs from `settings` after the context updates.
- **Deferred (onboarding):** changes stay in the draft. `commit()` exposes the final patch so onboarding can save `onboardingCompleted`, engine, model, and URL in one write.

Both modes share validation, cache checks, consent, preparation, and recovery. The hook keeps a single `draft` object and only writes through the adapter in immediate mode, avoiding a second persisted model.

### 3. Readiness is derived, not a `prepared` flag

`ready` is computed:

- `manual` → always ready.
- `libre` → ready when the endpoint normalizes to a valid `http(s)` URL (default is valid).
- `local` → ready when a compatible model is selected and either its cache is present or preparation completed in this session; while unknown, not ready.

This replaces onboarding's local `prepared` boolean, which ignored an already-cached model. Preparation still runs explicitly when the user presses **Download and prepare**, but a cached model satisfies the onboarding gate without re-downloading. If cache inspection fails, the gate stays closed and the shared error offers retry, another model, LibreTranslate, or manual mode.

### 4. Manual mode is additive

- Extend `TranslationEngine` to `"local" | "libre" | "manual"`.
- Add `manual` to settings normalization/validation and snapshot parsing. Unknown values still fall back to `local`, so old data opens unchanged.
- `TranslationManager.configure` accepts `manual`: it cancels local preparation, clears the prepared/selected model, and reports a ready status without loading a model. `prepare()` is a no-op and `translate()` rejects defensively if called.
- With `manual`, `SettingsContext` still configures the manager so mode changes are observed, but no worker or endpoint work starts.
- Add Card checks the persisted mode before translation. In manual mode it fetches examples according to the existing example mode, leaves the translation field empty, and shows a hint. Saving already requires a non-empty translation.

Alternatives considered: treating manual as "LibreTranslate with no URL" (would risk accidental requests), or only handling it in the UI (would leave manager and import/export inconsistent). An explicit union value is smaller and safer.

### 5. One consent and cache flow

The hook owns `getPreparationInfo` and `getCacheStatus` calls and a single `pendingDownload` state. In Settings, choosing an uncached model opens consent; in onboarding, **Download and prepare** shows the same consent copy inline. `confirmDownload` persists the model first (immediate mode) and then prepares. Cancelling keeps the previous model and reports it once, rather than duplicating messages per screen.

### 6. Advanced controls are a variant flag

`variant="settings"` renders active model, backend, capability summary, cached size, delete/re-prepare, and connection test. `variant="onboarding"` renders only the mode choice, compatible model list, progress/cancel/retry, endpoint/key preview (read-only during onboarding), and manual explanation.

Rationale: onboarding should stay short, but the underlying behavior is the same. A variant flag avoids a second component and keeps the advanced controls out of first run.

## Risks / Trade-offs

- **Optimistic settings writes can race the settings context** → Apply the patch locally, persist, then reconcile from `settings`; ignore stale responses and keep one pending action at a time.
- **Cached model detection may be slow or unavailable** → Treat unknown as not ready, keep the gate closed, and offer retry/alternate/remote/manual instead of failing silently.
- **Manual mode could still trigger example requests** → Document that only translation is disabled; keep the existing example-mode behavior and cover it in tests so no worker/translation request occurs.
- **Shared hook becomes a god object** → Keep it translation-setup-specific; export focused actions and avoid adding unrelated settings (theme, examples, updates).
- **Onboarding and Settings can still drift in copy** → Render copy from the shared component, not from the route; test both variants for key labels and recovery messages.
- **Removing the old onboarding screen could regress the required gate** → Keep the confirmation step and test that Start learning stays disabled until `ready` is true.

## Migration Plan

1. Ship the additive `manual` value; no Dexie version bump is needed.
2. Existing settings and snapshots normalize missing/unknown engines to `local`; imports accept `manual`.
3. Roll back by redeploying the previous build. A snapshot containing `manual` is rejected by older builds only if they validate engine values strictly, so keep a current export before rollback; notebook records themselves are unchanged.

## Open Questions

None. The persistence mode, manual semantics, and advanced-control split are decided above; remaining work is implementation detail.
