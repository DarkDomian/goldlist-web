# Manual checks

Run these after a production build (`npm run build && npm run preview`) on a phone-sized viewport.

## Mobile layout

- Onboarding, Current Day, Distillation, Archive, Card detail, and Settings fit a 390 px wide screen without horizontal scrolling.
- The bottom navigation remains reachable and does not cover the final card or form control.
- The Add Card sheet scrolls when the keyboard is open and keeps Save/Cancel reachable.
- Tap targets (navigation links, theme buttons, status/action buttons) are at least 44 px tall.
- Cards are full width and route changes focus the main region without scrolling past it.
- Learned and unlearned archive chips show only the word, wrap across rows, and remain at least 44 px tall.
- Waiting chips show only Copper, Silver, or Gold with crisp metallic backgrounds and no blur.
- Forward navigation starts at the top of the page; browser Back restores the previous scroll position.
- Safe-area insets are respected on a notched device (portrait and landscape).

## Accessibility and focus

- Every status circle is announced as "Status: Copper/Silver/Gold/Learned/Unlearned".
- Waiting cards are announced as "Waiting copper/silver/gold card" and never expose the word or translation.
- The add-card dialog traps focus, closes with Cancel, and returns focus to the add button.
- Buttons have visible focus rings and all controls are operable with the keyboard only.
- Text and status colors meet contrast in light, dark, and system themes; System follows device changes.
- Automatic and Manual example selection both persist after reload; Manual allows zero to three choices and custom examples.
- The distillation answer can be submitted with Enter, and feedback is announced after submission.

## Offline and storage

- Load the app online once, then switch the browser to offline and reload; onboarding/Current Day still renders.
- Adding a card offline falls back to manual translation and saves locally.
- Onboard in manual mode, go offline, reload, and add a card with a typed translation; confirm no model or translation endpoint is contacted.
- A card distilled offline remains learned after an online reload.
- Denying persistent storage does not block startup, adding, or distilling.

## Translation setup and model cache

- On a fresh profile, onboarding shows the intro, then the shared translation setup, then confirmation. Local is selected by default. **Continue** stays disabled until the local model is cached or prepared, or LibreTranslate or manual is ready. An already cached model opens the gate without another download; **Download and prepare** shows the estimated size and the shared progress bar when a download is needed.
- Confirm onboarding and Settings → Translation show the same Local model, LibreTranslate, and Manual choices and the same validation and recovery messages. Onboarding hides cache diagnostics, cache deletion, and the endpoint/key fields.
- Start a local download, cancel it, and confirm the step remains usable and no partial model is reported as ready. Retry and confirm preparation completes.
- Choose the other compatible model radio and confirm a size-consent dialog appears. Cancel leaves the previous model selected; confirm downloads the new model and updates Settings → Translation.
- In Settings → Translation, confirm Active model, Backend, and Cache. Delete the downloaded model and confirm cards, examples, attempts, and settings are untouched. Prepare again and confirm the download restarts.
- Select Manual in Settings and confirm the local model list, cache controls, and LibreTranslate endpoint/key fields disappear. Reload and confirm manual mode persists.
- Add a word in manual mode and confirm the translation field starts empty, saving without a translation is blocked with an actionable message, and saving a typed translation works without a model or endpoint request.
- In Add Card, confirm **Translation mode** starts from the Settings engine and offers Local model, LibreTranslate, and Manual with the current card's choice pressed. Confirm the hint says the choice applies only to this card.
- Start a translation or preparation and confirm the card mode selector is disabled until the work finishes or reaches the consent prompt.
- After translating and selecting examples, switch the card mode. Confirm the word, candidates, and selected examples remain, an automatically generated translation is cleared, and a user-typed translation is kept.
- Save a card with a mode different from Settings, then open Settings and another Add Card session. Confirm Settings and the next card still use the saved default.
- From the consent prompt or a failure, try **Use LibreTranslate**, **Enter manually**, retry, and cancel. Confirm only the card mode changes and the Settings engine, model, and endpoint remain unchanged.
- If the saved LibreTranslate endpoint is missing or unusable, confirm Add Card explains the issue, links to Settings → Translation, sends no request, and still allows a manual translation.
- The shared model list shows each entry's coverage, approximate size, backend, compatibility, summary, and guidance. Confirm the compact fixed-pair entry reads **English → Russian only**, the multilingual entries read **Multilingual · tested English → Russian**, and incompatible entries keep their summary next to the reason.
- Choose the compact **Opus-MT English → Russian · WebAssembly** radio, confirm the size consent uses about 120 MB, and prepare it. Confirm Settings → Translation shows its coverage and summary and that a translation still fills in Add Card.
- Compare the compact model with TranslateGemma, then delete one model's downloaded files and confirm the other model's cache status does not change. Confirm the compact model never becomes the automatic default in a fresh profile or after importing settings that do not name it.
- The default local catalog selects `TranslateGemma 4B · WebGPU` (`translategemma-4b-q4f16-webgpu`, attempt `webgpu/q4f16`) when WebGPU and FP16 are available; otherwise it selects `TranslateGemma 4B · WebAssembly` (`wasm/q4`). A saved `opus-mt-en-ru-q8-wasm` choice is kept only while WebAssembly is available.
- With a real browser online, add a new word and confirm one shared status bar shows the percentage above the bar and the phase in the summary, then a Russian translation fills in.
- If WebGPU is unavailable, confirm the same status bar reports the fallback while the WASM path produces a translation. If WebGPU loads but fails later, confirm the ordered second attempt is `wasm/q4`.
- On a browser without WebGPU, prepare `TranslateGemma 4B · WebAssembly` and add a word. The 4-bit model must load and translate without a `GatherBlockQuantized` error; confirm the worker runs the jsep ONNX Runtime binary (`npm run check:bundle` reports it).
- Deny network access after the first model download and confirm the cached model still translates. Reload while offline and add another word to confirm the prepared model survives the reload.
- LibreTranslate sends `POST {url}/translate` with JSON `{"q":"<text>","source":"auto","target":"ru","format":"text"}` and adds `api_key` only when a session key is entered. The key must disappear after the browser session ends and must not appear in exported data.
- Point the URL at an unreachable or CORS-blocking host and confirm the Add Card message offers manual translation or a local model instead of silently switching providers. Offline with LibreTranslate selected must still allow manual entry.
- Switch to LibreTranslate in Settings, reload, and confirm the local model is no longer loaded or downloaded until you switch back.

## Installed app updates

Build and preview two versions from the same origin (for example, build A, install/load it once, then build B with a different `BUILD_ID` or package version and replace `dist/`).

- Confirm `dist/version.json` contains `version` and `buildId`, and that `dist/sw.js` precache entries do not include `version.json`.
- Load build A, let the service worker control the page, deploy build B, and use Settings → About → Check for updates. Confirm the available version appears.
- In the update prompt, choose **Later** and confirm it stays hidden after a reload in the same tab. Open a new tab/session and confirm the prompt can appear again.
- Open Add Card or type a distillation answer when the prompt is due, and confirm the prompt waits until the dialog closes or the answer is cleared or submitted.
- Choose **Update now** and confirm the page reloads once after activation. Confirm cards, settings, examples, attempts, and an export are unchanged, and that the downloaded translation model does not need to download again.
- Deploy build A again, update, and confirm rollback works without clearing site data. Do not serve `version.json` with an immutable cache header.

## Data portability

- Settings → Your data → Export downloads valid JSON with schemaVersion 1 and no Tatoeba cache.
- Import a valid file and confirm the preview counts before choosing Merge or Replace.
- Merge skips duplicate IDs and normalized words and reports imported/skipped counts.
- Replace asks for confirmation, downloads a backup JSON first, and leaves the prior data untouched if the download fails.
- Import a malformed or newer-schema file and confirm the error without data changes.

## Cutoff

- Add a card before local midnight, leave the app open, and confirm it moves to Waiting after midnight.
- Put the device to sleep across midnight, reopen the app, and confirm the startup catch-up moves the card.
