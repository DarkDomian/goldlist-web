# GoldList

A local-first GoldList vocabulary notebook for Russian speakers learning English.
Add a word, let it rest for 14 days, then try to recall its Russian translation.
Everything stays in the browser: no account and no application server.

![goldlist banner](./misc/aurum-baner.jpg)

## Features

- English-language onboarding, Current Day, Distillation, Archive, Card detail, and Settings views.
- Copper → silver → gold distillation stages with a 14-calendar-day freeze at local midnight.
- Automatic English-to-Russian translation with a local model — a compact fixed-pair Opus-MT option or the larger multilingual TranslateGemma (WebGPU/WASM) — an optional LibreTranslate endpoint, or an explicit manual mode.
- Up to three Tatoeba example sentences per card, cached for offline use. Examples can be selected automatically or chosen manually from candidates.
- Custom examples can be added, edited, and deleted while creating a card or from card detail.
- Fixed-height card previews fade only when content overflows; card detail keeps the full content.
- Normalized answer checking with comma, semicolon, and slash translation variants.
- Learned cards hide the Russian translation; missed gold cards become unlearned and leave rotation.
- Compact archive chips for learned/unlearned words and metallic status chips for waiting cards.
- Re-learn and cascading delete actions for archived cards.
- IndexedDB persistence, light/dark/system themes, installable PWA, and offline app-shell support.
- Versioned JSON export and merge/replace import, with a backup download before replacing data.
- A due-card badge and startup catch-up after the device has been asleep across midnight.

## Stack

Vite, React 19, TypeScript, React Router, Dexie (IndexedDB), `@huggingface/transformers`,
`vite-plugin-pwa`, Vitest, Testing Library, and Playwright.

## Getting started

Requires Node.js 20 or newer and npm.

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Onboarding and Settings share one translation setup. Choose
local translation, LibreTranslate, or manual before the first card. Local translation
downloads the selected local model once and later reuses the browser cache;
manual mode loads no model and sends no translation request. Use Settings → Theme to choose
Light, Dark, or System; System follows your device preference and updates when it changes.
Settings → Example selection switches between automatic and manual Tatoeba choices.
Settings → Translation lets you change the engine, model, endpoint, and session API key.

### Scripts

| Command                | Purpose                                           |
| ---------------------- | ------------------------------------------------- |
| `npm run dev`          | Start the Vite development server.                |
| `npm run build`        | Type-check and build the production app.          |
| `npm run preview`      | Serve the production build locally.               |
| `npm test`             | Run the Vitest unit and component suite.          |
| `npm run test:watch`   | Run Vitest in watch mode.                         |
| `npm run test:e2e`     | Build and run the Playwright smoke tests.         |
| `npm run lint`         | Run ESLint.                                       |
| `npm run typecheck`    | Run TypeScript without emitting.                  |
| `npm run check:bundle` | Verify the initial JS stays under 500 kB gzipped. |

Playwright needs a browser once: `npx playwright install chromium`.

## How the app works

The domain model is intentionally small:

- `copper`: newly added, waits in Current Day until the next cutoff.
- `silver`: missed copper, rests for 14 days before the next distillation.
- `gold`: missed silver, rests for another 14 days.
- `learned`: recalled successfully, shown in the Learned archive without its translation.
- `unlearned`: missed gold, leaves rotation and remains in the Unlearned archive.

At the local-midnight cutoff, every copper card created before today receives a due date
14 days later. Distillation is atomic: the attempt and card update commit together.

## Architecture

```
src/
  app/        Providers, settings/theme, app shell, routes, startup cutoff
  data/       Dexie schema, repositories, IDs, typed errors
  domain/     Pure types, normalization, scheduling, transitions, selectors
  features/   Onboarding, add card, today, distillation, archive, detail, settings
  services/   Translation worker/client, Tatoeba adapter, cutoff scheduler, storage
  ui/         Shared components, hooks, and styles
tests/
  domain/     Pure rule tests
  data/       fake-indexeddb repository and transaction tests
  services/   Translation, Tatoeba, scheduler, and persistence tests
  features/   Testing Library page and flow tests
  app/        Routing, guards, and shell tests
  e2e/        Playwright smoke and offline tests
scripts/      Production bundle budget check
docs/         Master spec, backlog, and manual accessibility/mobile checklists
openspec/     Change proposals, specs, design, and task history
```

## Translation

Onboarding and Settings render the same translation setup, so the Local model,
LibreTranslate, and Manual choices use one catalog, consent, preparation, cancellation,
retry, and recovery path. Onboarding uses a compact first-run variant and hides cache
diagnostics and deletion.

Add Card also shows a **Translation mode** selector for the current card. It starts from
the persisted Settings choice and applies only to that card: switching modes changes the
provider for the current attempt without writing Settings, so later cards keep the saved
default. The selector is disabled while a translation, preparation, download, consent
prompt, or save is active.

- Changing modes keeps the entered word, fetched candidates, selected examples, and any
  user-typed translation. An automatically generated translation is cleared because it
  belongs to the previous provider.
- Consent, download, retry, cancel, **Use LibreTranslate**, and **Enter manually** change
  only the card mode. They never rewrite the persisted engine, model, or endpoint.
- If the configured remote endpoint is missing or unusable, Add Card explains the problem
  and links to Settings → Translation instead of sending a request; the card stays usable
  in manual mode.

Local translation runs through `@huggingface/transformers` with a catalog limited to the
app's fixed English → Russian pair:

- [`onnx-community/translategemma-text-4b-it-ONNX`](https://huggingface.co/onnx-community/translategemma-text-4b-it-ONNX)
  is a large multilingual chat model with a WebGPU `q4f16` variant and a WebAssembly `q4`
  variant. It has the highest quality rank and remains the automatic default on compatible
  devices. The WebGPU model attempts WebGPU first and falls back to WASM in the same status
  display.
- [`Xenova/opus-mt-en-ru`](https://huggingface.co/Xenova/opus-mt-en-ru) is a compact
  fixed-pair Marian model with ONNX `q8` weights on WebAssembly, about 120 MB with a 2 GB
  memory floor. It is an explicit choice for a smaller download and lower memory use;
  automatic selection never switches to it, so existing users keep their default.

The shared onboarding/Settings model list shows each entry's coverage, approximate size,
backend, compatibility, short summary, and selection guidance. Coverage is labeled as
fixed-pair English → Russian only, or multilingual with only the tested English → Russian
pair named; the app does not claim untested language pairs. Incompatible entries stay
visible with a reason and cannot be selected.

- Onboarding prepares the local model before completion. Settings can prepare or delete it
  later. Do not start a download until the user has chosen the local option or confirmed
  the estimated size.
- The first download can be hundreds of megabytes to a few gigabytes depending on the
  selected model and browser cache state. Keep the tab open and watch the shared progress
  bar.
- Model files live in the browser Cache Storage (`transformers-cache`), not in IndexedDB.
  Deleting them does not remove cards, settings, examples, or attempts.
- Once prepared, local translation works offline and reuses the prepared model. If WebGPU
  fails during loading, the app reports the fallback and continues with WASM.
- A timeout, download failure, or model failure switches Add Card to manual translation;
  the entered word is preserved and the app remains usable without the model.
- One shared status bar reports queued, downloading, initializing, ready, translating, and
  error states, with the aggregate percentage above the bar and the current phase in the
  summary.
- Local translation is the default and never sends words to a translation server.

### Manual translation

Manual mode is an explicit persisted choice, not only a failure fallback. Add Card can
also select Manual for one card without changing the saved default.

- Add Card opens the Russian translation field empty and editable; saving requires a
  non-empty translation.
- No translation worker starts, no local model is loaded or downloaded, and no translation
  endpoint is contacted. Tatoeba examples still follow the configured example mode.
- Manual translation works offline and can be selected during onboarding or later in
  Settings → Translation.

### LibreTranslate and privacy

LibreTranslate is opt-in. When it is selected, only the submitted English word or phrase
is sent to the configured endpoint; other notebook data and Tatoeba cache entries are not.
The default endpoint is `https://libretranslate.com/translate` and can be changed in Settings.

- The optional API key is stored only in `sessionStorage` and the translation manager's
  memory. It is not written to IndexedDB, included in exported JSON, or displayed in clear
  text after saving, and it is cleared when the browser session ends.
- Public LibreTranslate instances may rate-limit or log requests. Prefer a trusted
  self-hosted endpoint if that matters.
- If the remote endpoint is offline, unreachable, CORS-blocked, or rejects the key, the
  app reports the failure and offers retry, LibreTranslate, or manual entry. It never
  silently switches to another provider.
- Selecting LibreTranslate for one card does not change Settings. A missing or unusable
  saved endpoint is reported with a link to Settings → Translation before any request is
  sent, and the card can still be completed manually.
- Model/dtype catalog entries live in `src/services/translation/models.ts`; the worker and
  provider adapters live in `src/services/translation/`.
- TranslateGemma is a Gemma model. Its use is subject to the
  [Gemma Terms of Use](https://ai.google.dev/gemma/terms). Review the model card before
  redistributing model files or hosting the app at scale.

## Offline behavior and storage

- `vite-plugin-pwa` precaches the app shell and generated assets; navigation falls back to
  `index.html` for client-side routes.
- Tatoeba examples are cached in IndexedDB for 30 days. Requests time out and fail soft;
  a card can always be saved without examples.
- The app requests persistent browser storage once on first launch. Denial is non-fatal.
- Local translation continues offline after the model is prepared. LibreTranslate requires
  a network connection and is not cached for offline use. Manual translation needs neither
  a prepared model nor a network connection.
- Deleting browser site data removes all cards, settings, and downloaded model files; export
  a snapshot first from Settings → Your data.

## Data portability

Settings → Your data exports one JSON snapshot with settings, cards, examples, and
distillation attempts. Tatoeba cache entries are excluded.

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-11-15T12:00:00.000Z",
  "appVersion": "0.1.2",
  "payload": {
    "settings": {},
    "cards": [],
    "examples": [],
    "attempts": []
  }
}
```

Import validates the full snapshot before changing data and shows record counts. Merge adds
non-conflicting records and skips matching IDs or normalized words; imported settings apply
only while the current settings are still defaults. Replace requires confirmation, downloads
the current snapshot as a backup first, and then clears and writes settings, cards, examples,
and attempts in one transaction. Older supported schema versions are migrated; newer versions
are rejected.

## Tatoeba attribution

Example sentences are fetched from the
[Tatoeba API](https://api.tatoeba.org) at request time. Tatoeba sentences are published
under [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/); attribution is shown
in this README and the app links back to Tatoeba through the sentence source metadata.

## Installed app updates

Each production build emits `dist/version.json` with the package version and a build ID.
The same build ID is compiled into the app as `__BUILD_ID__`; set `BUILD_ID` when building to
provide your own value, otherwise the CI commit SHA or a timestamp is used.

- The app checks for a new service worker at launch, every six hours, and when the browser
  comes back online. Settings → About also has a manual **Check for updates** action.
- `version.json` is fetched with `cache: "no-store"` and is deliberately excluded from the
  Workbox precache, so a new deployment is visible without a stale manifest.
- An update is offered only when a newer build metadata file and a waiting service worker are
  both present. The prompt shows the current and available versions, with **Update now** and
  **Later**. **Later** hides the prompt for the current browser session.
- Update prompts wait while the Add Card dialog is open or a distillation answer is being
  entered or submitted, so activation cannot interrupt unfinished input.
- **Update now** asks the waiting worker to activate. After the `controllerchange` event the
  page reloads once, with no automatic reload loop. If activation does not complete, the
  current version keeps running and the prompt reports the failure.
- Activation only replaces the app shell. It never clears IndexedDB, Tatoeba caches, the
  downloaded translation model, or the current notebook. Cards, settings, examples,
  attempts, and exports remain available after the reload.
- Background check failures are quiet and never block the app. A failed manual check shows
  an error in Settings.

To roll back, redeploy the previous `dist/` output (including its `sw.js`, `version.json`, and
hashed `assets/`). Browsers keep the newer worker until they receive the older one and reload;
notebook data is unaffected because the schema is unchanged. Do not serve `version.json` with
an immutable cache header; a short `no-cache` or `max-age=0` policy is appropriate.

## Deployment

The build output in `dist/` is fully static.

1. Run `npm run build`.
2. Upload `dist/` to any HTTPS static host (Netlify, Cloudflare Pages, GitHub Pages, S3, nginx).
3. Configure an SPA fallback so unknown paths serve `index.html`.
4. Serve over HTTPS: service workers and persistent storage require a secure context
   (`localhost` is treated as secure for development).
5. Do not strip `sw.js`, `manifest.webmanifest`, `version.json`, or the `assets/` directory.
   Serve `version.json` without an immutable cache policy so update checks see new builds.
6. Run `npm run check:bundle` in CI after `npm run build`; it reads the initial JS files
   from `dist/index.html`, excludes lazy chunks and model files, and enforces the 500 kB
   gzipped budget.
7. Playwright starts its own preview server; in CI run `npm run test:e2e` after installing
   Chromium. Set `CI=1` to disable server reuse.
8. Verify a production deployment by loading the installed app, checking Settings → About,
   and confirming that a new `version.json` appears without a full site-data reset.

### GitHub Pages

The repository deploys to
[`https://darkdomian.github.io/goldlist-web/`](https://darkdomian.github.io/goldlist-web/)
through `.github/workflows/deploy.yml`. In the repository settings, set
**Pages → Build and deployment → Source** to **GitHub Actions**.

Because this is a project site, the app is built with `BASE_PATH=/goldlist-web/` so that
assets, the router, the manifest, and the service worker resolve under the subpath. The
workflow also copies `index.html` to `404.html`, which provides the SPA fallback for direct
links such as `/goldlist-web/today`.

To reproduce the Pages build locally:

```sh
BASE_PATH=/goldlist-web/ npm run build
npm run preview
```

Open `http://localhost:4173/goldlist-web/`.

Root deployments (a custom domain or the `darkdomian.github.io` repository) can omit
`BASE_PATH`; the default base is `/`. An SPA fallback is still required for direct links.

No environment variables are required for a root deployment. `BASE_PATH` only changes the
public URL path. `VITE_E2E=1` swaps in a fake translation service for Playwright only and
must not be used for a real deployment.

## Limitations

- The UI is English-only.
- The language pair is fixed to Russian native speakers learning English.
- Automatic translation with local mode depends on a model download and a capable
  browser: about 120 MB for the compact fixed-pair model, or a few gigabytes for
  TranslateGemma. Manual translation has no download or device requirement.
- Tatoeba examples depend on a third-party API; offline cards may have no examples.
- There is no account sync or server backup; snapshots are manual JSON files.
- The GoldList method is a practical heuristic, not a clinically proven protocol.

## Manual checks

See [docs/manual-checks.md](docs/manual-checks.md) for the mobile, accessibility, offline,
translation, and cutoff checklist that complements the automated suite.

## About the method

GoldList is a low-effort vocabulary-learning technique popularized by David James.
A learner writes a short list of words or phrases together with their meanings, then sets
it aside. After a rest period of roughly two weeks, the learner performs a "distillation":
they test themselves on each item and copy only the ones they could not recall into a new,
shorter list. The cycle repeats at spaced intervals, and every pass strips away remembered
items until only a small "gold list" of stubborn words remains. The method deliberately
avoids cramming: the rest periods, the act of writing, and the gradual narrowing are meant
to let long-term memory do the work.

The method is not a formally validated protocol, but its mechanics align with robust
findings in cognitive psychology. Spacing study over time yields better long-term retention
than massing it together (the spacing effect; see Ebbinghaus's forgetting curve and Cepeda
et al.'s 2006 meta-analysis). Retrieving information from memory strengthens it more than
rereading (the testing effect; Roediger & Karpicke, 2006). Concentrating later study on the
items that were not recalled resembles corrective restudy after retrieval practice, and the
increasing intervals approximate expanding retrieval schedules — the "desirable
difficulties" that make learning effortful but durable (Bjork & Bjork, 2011).

This app digitizes that workflow while preserving its low-friction, local-first spirit:
words are captured as they are encountered, spaced distillations are scheduled
automatically, and all data stays in the browser. Because the specific GoldList protocol
has little direct experimental evidence, the app treats it as a practical heuristic built
on well-established spacing and retrieval principles rather than a proven optimal method.
Its goal is to make consistent, low-stress practice easy enough to sustain.
