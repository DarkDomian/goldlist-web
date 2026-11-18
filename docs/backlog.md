# Backlog

Post-MVP ideas captured during the MVP review. This is an inbox, not a specification. When an item is ready to implement, promote it to an OpenSpec change under `openspec/changes/`; group related items into one shippable patch instead of creating one change per bullet.

## To implement

### Translation engine and model selection

- [ ] `feature` Deliver translation-engine selection end-to-end across the onboarding tour, Settings, runtime loading, compatibility checks, caching, and error recovery.
  - **Onboarding tour:** after theme/setup and before the first card, show a required translation step. It states that a language model will be downloaded, shows the estimated storage for each local option, and offers two explicit choices: "Download local model" and "Use LibreTranslate". No download starts before the choice. "Download local model" shows size and progress plus a cancel action; cancelling returns to the choice. "Use LibreTranslate" skips the download and records the online provider.
  - **Model catalog:** list all supported local models with name, approximate size, precision/backend, and compatibility. Auto-select the best compatible model. Incompatible models remain visible and disabled with the reason "not supported by this device"; selecting one never changes the active model. Include a smaller CPU/WASM or lower-precision option for devices without WebGPU/F16.
  - **Capability detection:** detect WebGPU availability and adapter limits, FP16 support, WASM SIMD/threads, device memory, and available storage. Use the result to choose the default model and dtype. If WebGPU fails during loading, switch to the compatible WASM model and report the switch in the shared translation status bar.
  - **Settings:** show the same local-model/LibreTranslate selector, active engine, compatibility status, and cached-model storage. Changing to a local model opens download consent with the size; choosing an incompatible model shows the device reason and keeps the previous engine. Provide "Delete downloaded model" and re-download when the cache has been evicted.
  - **LibreTranslate:** use a public LibreTranslate endpoint by default and allow a custom URL/key for self-hosted instances in Settings. Show online/privacy/rate-limit notes. If the endpoint is unavailable, offer the cached local model or manual translation; never silently send text to another provider.
  - **Caching and offline:** reuse the downloaded model across reloads, days, and the installed PWA; show cache/storage status. A cached local model works offline. If the model is missing or evicted, show the estimated download and ask before downloading again.
  - **Failures and diagnostics:** distinguish download, initialization, inference, and timeout failures with actionable messages. A local failure offers Retry, LibreTranslate, and manual translation. Add a repeatable real-browser smoke test for download, inference, fallback, and offline reuse.

### Installed app updates

- [ ] `feature` Make installed-PWA updates explicit, versioned, and data-safe.
  - Check for a new service worker on every launch and every 6 hours while the app is open; show the current and available version in Settings.
  - When an update is ready, show a non-blocking prompt "Version X is ready" with "Update now" and "Later". "Update now" activates the waiting worker and reloads once. "Later" dismisses the prompt; the app asks again on the next launch, never during an active card or distillation.
  - If the device is offline or the update download fails, keep the current version and cache, and retry on the next connection or launch. Keep the previous cache until activation succeeds; if activation fails, stay on the current version and show an error.
  - Dexie migrations preserve existing cards, settings, examples, and attempts. Do not clear IndexedDB during an update. Export remains available before updating.

### Adding words from external sources

- [ ] `feature` Add one external-word intake flow for the share sheet, clipboard, and duplicate merges.
  - **Share target:** register Web Share Target for `text/plain`. Shared text is trimmed and whitespace-collapsed; the first line becomes the word or phrase. For a shared URL, use the shared title when present; otherwise use the last non-empty path segment with `-` and `_` converted to spaces. An empty result opens Add Card with an empty input and an explanatory message.
  - **Queue:** every share is written to a pending queue in IndexedDB. If the app is active and "Open Add Card after share" is enabled, open Add Card prefilled and mark the queued item as in progress. On a cold start, open Today with a pending badge; tapping the badge or a pending item opens Add Card. Items survive reload and offline use until added or dismissed.
  - **Clipboard:** Add Card has an explicit "Paste from clipboard" action that calls `navigator.clipboard.readText()` only on a user gesture. Success fills the input after normalization; permission denial or an insecure context shows manual paste instructions. The clipboard is never read on page load.
  - **Examples:** shared and pasted words follow the Settings example mode. Automatic mode fetches up to three Tatoeba examples; manual mode shows the candidate list. Offline saves the card without examples.
  - **Duplicates:** submitting an existing normalized word never creates a second card. Update the existing card with the submitted translation, merge new examples with case-insensitive deduplication, preserve attempt history, set status to `copper`, set `scheduledFor` to null, set `statusChangedAt` to now, move the card to Today, and open the existing card.
  - **Settings:** "Open Add Card after share" is enabled by default; disabling it leaves shares in the pending queue. The pending badge clears when the queue is empty.
  - **Platform fallback:** on iOS Safari, where Web Share Target is unavailable, Add Card exposes the same clipboard paste action and the install/help text explains the limitation.

## Resolved

- [*] `ux` Fixed-height card previews with overflow fade, accessible content, and user examples before Tatoeba examples.
- [*] `feature` Automatic or manual selection from Tatoeba example candidates, capped at three.
- [*] `feature` Custom user examples with create, edit, and delete from Add Card and Card detail.
- [*] `ux` One shared translation-model loading status with aggregate progress above the bar and WebGPU-to-WASM fallback.
- [*] `feature` Re-learn learned/unlearned cards from Card detail while preserving examples and attempt history.
- [*] `ux` Compact archive word chips and metallic waiting chips.
- [*] `ui` Replaced the broken text plus with an accessible inline SVG icon.
- [*] `ux` Replaced the skip-link with route scroll restoration and focus management.
- [*] `feature` Light/dark/system theme switch with persistence and pre-paint theme resolution.
- [*] `feature` Versioned JSON export and merge/replace import with preview counts and a backup before replacement.
- [*] `bug` Stabilized the mobile shell so Settings/Today navigation no longer jumps.
- [*] `ui` Normalized card word spacing and line-height.
- [*] `ui` Set `align-items: center` on `.app-header` so header items align consistently across screens.
