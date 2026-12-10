# Changelog

Each release lists the `feat`, `fix`, `perf` and `revert` commits that reached `main` since the one
before. The Release workflow (`.github/workflows/release.yaml`) writes these entries; see
RUNBOOK.md → Releasing.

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
