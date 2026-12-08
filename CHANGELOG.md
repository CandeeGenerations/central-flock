# Changelog

Each release lists the `feat`, `fix`, `perf` and `revert` commits that reached `main` since the one
before. The Release workflow (`.github/workflows/release.yaml`) writes these entries; see
RUNBOOK.md → Releasing.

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
