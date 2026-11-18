# Backlog

Post-MVP ideas captured during the MVP review. This is an inbox, not a specification. When an item is ready to implement, promote it to an OpenSpec change under `openspec/changes/`; group related items into one shippable patch instead of creating one change per bullet.

## To implement

### Translation setup consistency

- [ ] `tech` Extract one shared translation setup component and state model for onboarding and Settings.
  - **One selector:** the Local/API/Manual choice, model catalog, compatibility reasons, download consent, preparation progress, cache state, endpoint/key fields, and recovery actions must come from one component and one state model rather than separate onboarding and Settings implementations.
  - **Shared behavior:** engine/model changes from either entry point use the same validation, consent, cancellation, persistence, timeout, and error handling. Onboarding and Settings must not drift in wording or recovery options.
  - **Tests:** component tests cover the shared selector from both entry points, including incompatible models, uncached downloads, cancellation, and preparation errors.

- [ ] `ux` Replace the separate onboarding translation screen with the shared Settings translation section to follow DRY.
  - **Onboarding flow:** show the same translation settings UI used in Settings during onboarding, before confirmation, instead of maintaining a second selector page.
  - **Required gate:** onboarding still requires a ready local model, a configured API, or an explicit manual mode before the user can finish.
  - **Short flow:** the shared section remains compact on first launch and does not expose advanced cache or diagnostic controls that are unnecessary during onboarding.

### Translation model catalog and language coverage

- [ ] `feature` Expand the model catalog and show a short in-app summary of each model's language coverage and intended use.
  - **Model summary:** show the supported source/target languages or pairs, approximate size, backend, compatibility, and a plain-language explanation. For example: "Helsinki-NLP EN–RU translates English to Russian and Russian to English only"; "Gemma is an open Google model that supports many languages and is a good fit for multilingual notebooks."
  - **Choice guidance:** explain when to choose a fixed-pair, compact model versus a larger multilingual model, including quality, speed, memory, and download tradeoffs.
  - **Catalog data:** model metadata must distinguish fixed pairs from multi-language coverage, and must not claim a language or direction that has not been tested.
  - **Future notebooks:** the catalog structure supports selecting a model per notebook language pair rather than assuming English/Russian forever.
  - **Tests:** cover multilingual models, fixed-pair models, unknown language metadata, and recommendation text on compatible and incompatible devices.

- [ ] `feature` Support different language pairs, excluding identity pairs such as English-to-English.
  - **Notebook languages:** each notebook stores its native and target languages. Existing notebooks migrate to Russian/English, and new notebooks choose a supported pair.
  - **Pair validation:** reject identity pairs such as `en→en` in normal translation mode, and either direction of a reversible pair can be selected without losing data.
  - **Model and API filtering:** only show models and API contracts that declare support for the selected pair. Unsupported pairs explain why and offer a compatible alternative.
  - **Whole flow:** onboarding, Add Card, Card detail, example language lookup, distillation prompts, answer normalization, export/import, and Settings use the notebook pair instead of hard-coded Russian/English.
  - **Tests:** cover migration, pair validation, direction switching, model filtering, and a full Add Card → distill flow in a non-default pair.

- [ ] `feature` Add monolingual study pairs for meaning-based learning.
  - **Study mode:** allow the same language on both sides (for example `en→en`) as an explicit definition/meaning mode, not as an ordinary translation pair.
  - **Meaning instead of translation:** generate or accept a natural-language explanation, definition, or paraphrase in the target language, with examples, rather than a one-word translation.
  - **Distillation:** the learner explains the meaning in their own words. Grading must evaluate semantic understanding rather than exact string equality, with a deterministic fallback when model-assisted grading is unavailable.
  - **Card model:** define how definitions, accepted meanings, learner explanations, and grading feedback are stored and displayed without revealing the expected meaning before recall.
  - **Scope:** this is a separate high-complexity change; keep it independent from ordinary language-pair support and budget explicit evaluation/quality work.

### Translation mode selection

- [ ] `feature` Add explicit translation modes: Local model / Translation API / Manual.
  - **Settings default:** the three-way selector sets the default mode. Manual mode never loads a local model or calls an API; Add Card opens with an empty translation field for the user to complete.
  - **Per-card override:** Add Card also offers Local / API / Manual for the current card. The card choice applies only to that card and does not change the Settings default.
  - **API switch only:** the card selector never configures an API. If API mode is selected without a valid configured contract, show a clear message with a link to Settings → Translation API and keep the card usable in manual mode.
  - **Mode changes:** switching modes preserves the entered word and examples, invalidates stale translation results, and never silently falls back to a different provider.
  - **Tests:** cover Settings persistence, per-card overrides not changing the default, manual mode making no worker/network request, missing API configuration redirecting to Settings, and safe mode switching.

### Translation model download resilience

- [ ] `feature` Remove app-imposed model preparation timeouts and make interrupted downloads resumable.
  - **Long downloads:** if no provider-side limit exists, allow the model to download for as long as necessary, including 30 minutes or more on slow connections. The app must not abort a healthy download because of its own timeout.
  - **Provider interruption:** distinguish local cancellation, provider/network interruption, and actual failure. Report "connection interrupted" only when the provider or network ends the transfer, and keep the current engine usable.
  - **Resume:** when the browser cache supports partial files, resume from the last completed file or byte after a retry, reload, or connection loss instead of starting the multi-gigabyte download again. Keep cancellation explicit and do not delete completed cache entries.
  - **Progress and tests:** retain aggregate progress, elapsed time, and cancel controls; simulate slow transfers and mid-download disconnects in tests.

- [ ] `tech` Complete and record a real-device smoke test for local model download, inference, WebGPU-to-WASM fallback, and offline reuse.

### Custom translation API

- [ ] `feature` Generalize LibreTranslate into a configurable translation API provider.
  - **Naming:** replace provider-specific UI wording with "Translation API" or "Remote API" while keeping editable endpoint and optional key fields. Local translation remains the default.
  - **Manual setup:** allow the user to set the endpoint, key, request timeout, headers, and privacy/rate-limit notes manually; the key remains session-only unless the user explicitly chooses otherwise.
  - **Custom contract:** support the built-in LibreTranslate request/response shape and a user-defined contract for method, body/query fields, headers, and response field mapping, so another JSON API can be used without code changes.
  - **Safety:** validate the contract before saving or testing, redact secrets in diagnostics and exports, and never silently switch to another provider when the configured API fails.

### Interactive onboarding tour

- [ ] `feature` Replace passive onboarding with an interactive guided tour using disposable sample data.
  - **Guided actions:** highlight the real controls and ask the learner to click Add a word, type a sample word, wait for the translation, and save the card. Continue through a simulated distillation rather than only describing it.
  - **Simulated time:** demonstrate the 14-day rest and distillation with a clearly marked demo timeline, without changing real notebook schedules or showing demo cards as genuine user data.
  - **Demo data:** keep sample cards isolated during the tour. At the end, ask whether to keep them as example cards or delete them, and persist that choice.
  - **Resilience:** provide skip/back controls and a path that still works when local preparation is unavailable, API mode is not configured, or the user chooses manual translation. Handle reduced motion, screen readers, keyboard navigation, and mobile layouts.
  - **Tests:** cover every tour step, skip/resume, simulated time, keep/delete cleanup, no demo-data leakage into real exports, and manual/API/local paths.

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

- [*] `feature` Translation-engine selection across onboarding and Settings: local model catalog, capability detection, consent/download/cancel/retry, WebGPU-to-WASM fallback, cache management, LibreTranslate endpoint/session key, manual recovery, documentation, and automated coverage.
- [*] `feature` Installed-PWA updates: version metadata, launch/6-hour/online/manual checks, user-controlled prompt, interaction lock, safe activation, Settings status, and regression coverage.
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
