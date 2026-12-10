# Changelog

Each release lists the `feat`, `fix`, `perf` and `revert` commits that reached `main` since the one
before. The Release workflow (`.github/workflows/release.yaml`) writes these entries; see
RUNBOOK.md → Releasing.

## [1.4.0](https://github.com/CandeeGenerations/central-flock/compare/v1.3.0...v1.4.0) (2026-12-10)

### Features

* add the TanStack Devtools panel in dev and move keyboard shortcuts to TanStack Hotkeys ([#125](https://github.com/CandeeGenerations/central-flock/issues/125)) ([34d92cf](https://github.com/CandeeGenerations/central-flock/commit/34d92cfd97e0d4c34fa79804a23135570839f4a3))
* copy production before new migrations and load staging with real data nightly ([#131](https://github.com/CandeeGenerations/central-flock/issues/131)) ([6dfc82e](https://github.com/CandeeGenerations/central-flock/commit/6dfc82ee3f9d46608c137fa04830e2f076401fea))
* let Bots read the printed church calendar and add, edit or delete its Events ([#128](https://github.com/CandeeGenerations/central-flock/issues/128)) ([0a09fb8](https://github.com/CandeeGenerations/central-flock/commit/0a09fb87b8f6b9f12f3b5c9258cf8ead92e26fd5))
* let Bots start and edit prayer chain Drafts, and list the ones waiting ([#133](https://github.com/CandeeGenerations/central-flock/issues/133)) ([7960230](https://github.com/CandeeGenerations/central-flock/commit/796023017d4ea53a5431906f974d5045d6ced3db))
* let the Shepherd's Assistant show each Bot's changes, and page the History slide-over ([#127](https://github.com/CandeeGenerations/central-flock/issues/127)) ([81ee669](https://github.com/CandeeGenerations/central-flock/commit/81ee669d2416eeea4aa9cc68022be64d5799b268))
* **tables:** add shared DataTable on TanStack Table and convert Groups ([#129](https://github.com/CandeeGenerations/central-flock/issues/129)) ([36a174e](https://github.com/CandeeGenerations/central-flock/commit/36a174ee1ad72ab27cd992f6a5d0ad59c68f5779))
* use the music schedule song picker on the worker's notes months ([#121](https://github.com/CandeeGenerations/central-flock/issues/121)) ([400971a](https://github.com/CandeeGenerations/central-flock/commit/400971a831f11e9c51efb7f4897bb50be21a147d))

### Bug Fixes

* lay out the Shepherd's Assistant card so long Areas wrap and Switch off has its own spot ([#120](https://github.com/CandeeGenerations/central-flock/issues/120)) ([3e46bb3](https://github.com/CandeeGenerations/central-flock/commit/3e46bb38f22638928968116dd9dfe00d4085ffd8))
* let deleting a recorder clear its records, and report sign-in errors to Sentry ([#122](https://github.com/CandeeGenerations/central-flock/issues/122)) ([1e42df0](https://github.com/CandeeGenerations/central-flock/commit/1e42df0fb8a4c8317c4a84dd300228331d8c909f))
* start the first Workers' Notes edition at lesson 1 ([#124](https://github.com/CandeeGenerations/central-flock/issues/124)) ([41a375b](https://github.com/CandeeGenerations/central-flock/commit/41a375bbd67465cfeef85f573d85a9a3ea60639d))

## [1.3.0](https://github.com/CandeeGenerations/central-flock/compare/v1.2.0...v1.3.0) (2026-12-10)

### Features

* check scripture references for overlap with earlier uses ([#113](https://github.com/CandeeGenerations/central-flock/issues/113)) ([55db9fc](https://github.com/CandeeGenerations/central-flock/commit/55db9fc563b2256e8eb5d6a3b260a068683d2026))
* let bots read the scripture history and check new references ([#114](https://github.com/CandeeGenerations/central-flock/issues/114)) ([8967c3f](https://github.com/CandeeGenerations/central-flock/commit/8967c3fecca60778a0cb53ab5e8b4f3340d827c1))
* send the sign-in code as a branded HTML email with a reply-to ([#118](https://github.com/CandeeGenerations/central-flock/issues/118)) ([489ba61](https://github.com/CandeeGenerations/central-flock/commit/489ba6114430b3299b2132b76aacb8a7ddefbac4))
* sign bots in to an mcp server, starting with the nursery schedule ([#111](https://github.com/CandeeGenerations/central-flock/issues/111)) ([7abb83e](https://github.com/CandeeGenerations/central-flock/commit/7abb83e83e9d28dc2e72ec8ff162be9014a235a3))
* sign in with passkeys or an emailed code instead of a password ([#116](https://github.com/CandeeGenerations/central-flock/issues/116)) ([6826a94](https://github.com/CandeeGenerations/central-flock/commit/6826a94ef5e8c765bb220338057b9adfbf8065d6))

### Bug Fixes

* load reflect-metadata first so sign-in works in production, and health-check deploys ([#117](https://github.com/CandeeGenerations/central-flock/issues/117)) ([2933dc4](https://github.com/CandeeGenerations/central-flock/commit/2933dc4be5ce815ea9bdd93923631c16dfa8a925))
* stop reporting cancelled passkey prompts to Sentry ([#119](https://github.com/CandeeGenerations/central-flock/issues/119)) ([3217928](https://github.com/CandeeGenerations/central-flock/commit/3217928084d3f42c39765f7a9cca56fdf492c996))

## [1.2.0](https://github.com/CandeeGenerations/central-flock/compare/v1.1.2...v1.2.0) (2026-12-08)

### Features

* link the sidebar version to its release or commit ([#108](https://github.com/CandeeGenerations/central-flock/issues/108)) ([1306652](https://github.com/CandeeGenerations/central-flock/commit/1306652dab4b504bdeed2eb9648111ac42e4dae8))

## [1.1.2](https://github.com/CandeeGenerations/central-flock/compare/v1.1.1...v1.1.2) (2026-12-08)

## [1.1.1](https://github.com/CandeeGenerations/central-flock/compare/v1.1.0...v1.1.1) (2026-12-08)

### Bug Fixes

* no login on pr environments ([#106](https://github.com/CandeeGenerations/central-flock/issues/106)) ([263d2d5](https://github.com/CandeeGenerations/central-flock/commit/263d2d561db86ded59ef9de4b90f41f02ebcb222))

## [1.1.0](https://github.com/CandeeGenerations/central-flock/compare/v1.0.1...v1.1.0) (2026-12-08)

### Features

* show the app version in the sidebar ([#104](https://github.com/CandeeGenerations/central-flock/issues/104)) ([92d42e3](https://github.com/CandeeGenerations/central-flock/commit/92d42e38662201fcc88eb42901e3666421872cd9))

## [1.0.1](https://github.com/CandeeGenerations/central-flock/compare/v1.0.0...v1.0.1) (2026-12-08)

## 1.0.0 (2026-12-08)

The first tracked release: Central Flock on TanStack Start (#99).

### Features

- **TanStack Start:** the app runs on TanStack Start and TanStack Router. Server functions replace
  the `/api` routes, and server routes handle login, webhooks, the CSV downloads, uploads and the
  Connections OAuth callback.
- **No Express:** Express, cors, cookie-parser and express-rate-limit are gone; rate limits use
  `server/lib/rate-limit.ts`.
- **API key route:** `POST /api/devotions/timestamps` accepts `X-API-Key` for the Premiere plugin.

### Bug Fixes

- **Cmd+K:** calendar search no longer reports an error when no calendars are configured (#94).
