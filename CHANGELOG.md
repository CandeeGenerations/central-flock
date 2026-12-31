# Changelog

Each release lists the `feat`, `fix`, `perf` and `revert` commits that reached `main` since the one
before. The Release workflow (`.github/workflows/release.yaml`) writes these entries; see
RUNBOOK.md → Releasing.

## [1.13.2](https://github.com/CandeeGenerations/central-flock/compare/v1.13.1...v1.13.2) (2026-12-31)

### Bug Fixes

* devotion copy descriptions show the right number and the script command is back ([99328aa](https://github.com/CandeeGenerations/central-flock/commit/99328aa95138382aa716c7a72099dc109bddd005)), references [#000](https://github.com/CandeeGenerations/central-flock/issues/000)

## [1.13.1](https://github.com/CandeeGenerations/central-flock/compare/v1.13.0...v1.13.1) (2026-12-27)

### Bug Fixes

* a new photo starts a new draft, and Discard deletes the sheet's draft ([a2fd683](https://github.com/CandeeGenerations/central-flock/commit/a2fd683aaee6db16984c3d4bc8fdb6a1fd4a52a5))
* scan a devotion sheet from a phone and finish it on the computer ([b21a3a8](https://github.com/CandeeGenerations/central-flock/commit/b21a3a8fa8008b7b75dc5378e71ac04a034554cb))

## [1.13.0](https://github.com/CandeeGenerations/central-flock/compare/v1.12.0...v1.13.0) (2026-12-22)

### Features

* move Claude Sonnet and Opus to 5.6 ([#202](https://github.com/CandeeGenerations/central-flock/issues/202)) ([5836524](https://github.com/CandeeGenerations/central-flock/commit/583652470e3dd742f4a1f5d21f802295cee7f536))

## [1.12.0](https://github.com/CandeeGenerations/central-flock/compare/v1.11.0...v1.12.0) (2026-12-18)

### Features

* redesign Upcoming Events with event types, and tidy Home's Jump back in ([#196](https://github.com/CandeeGenerations/central-flock/issues/196)) ([731677c](https://github.com/CandeeGenerations/central-flock/commit/731677ccc5bf9a8d83f80ac1219fd4b31456cafe))
* starting event types, and Calendar Print events on Upcoming Events and Week Ahead ([#200](https://github.com/CandeeGenerations/central-flock/issues/200)) ([46a234f](https://github.com/CandeeGenerations/central-flock/commit/46a234feb6de1180130e576e2e487ba70755d06f))

### Bug Fixes

* name every document download like the Nursery and Special Music ones ([#197](https://github.com/CandeeGenerations/central-flock/issues/197)) ([2adb167](https://github.com/CandeeGenerations/central-flock/commit/2adb16794c499422c497387b7f4c4c9c5f992fb6))
* put the theme verse reference on its own line on Workers' Notes ([#201](https://github.com/CandeeGenerations/central-flock/issues/201)) ([6af1f5a](https://github.com/CandeeGenerations/central-flock/commit/6af1f5a176c485726ec4f5ad8dc7defb5b17945a))
* Schedule Scan tabs, service checkboxes and photo panel fit their space ([#199](https://github.com/CandeeGenerations/central-flock/issues/199)) ([872440b](https://github.com/CandeeGenerations/central-flock/commit/872440b7169fe62acf7617dd0edc5ce664dc500e))

## [1.11.0](https://github.com/CandeeGenerations/central-flock/compare/v1.10.3...v1.11.0) (2026-12-18)

### Features

* option to put the calendar month name above the grid ([#194](https://github.com/CandeeGenerations/central-flock/issues/194)) ([580dd07](https://github.com/CandeeGenerations/central-flock/commit/580dd07ed81a4d89760719d72a491a1b7daed2e0))

## [1.10.3](https://github.com/CandeeGenerations/central-flock/compare/v1.10.2...v1.10.3) (2026-12-17)

### Bug Fixes

* autosave Calendar Print page details ([37a59b9](https://github.com/CandeeGenerations/central-flock/commit/37a59b9fd25d70b49dd8aabd086a94716e9aeafb))

## [1.10.2](https://github.com/CandeeGenerations/central-flock/compare/v1.10.1...v1.10.2) (2026-12-17)

### Bug Fixes

* Calendar Print polish (preview card, colour swatch, menu highlight, schedule beside theme) ([#191](https://github.com/CandeeGenerations/central-flock/issues/191)) ([eae4542](https://github.com/CandeeGenerations/central-flock/commit/eae4542bf30f436be5f7def3c6336dc128b42344))

## [1.10.1](https://github.com/CandeeGenerations/central-flock/compare/v1.10.0...v1.10.1) (2026-12-15)

### Bug Fixes

* sharpen guest re-air suggestions (subcode, AI talking points) ([#189](https://github.com/CandeeGenerations/central-flock/issues/189)) ([1981a8d](https://github.com/CandeeGenerations/central-flock/commit/1981a8d7fe5ce1d8941d6a98b44475135304829c))

## [1.10.0](https://github.com/CandeeGenerations/central-flock/compare/v1.9.0...v1.10.0) (2026-12-15)

### Features

* mark guest devotionals as re-airs ([#187](https://github.com/CandeeGenerations/central-flock/issues/187)) ([d9fc370](https://github.com/CandeeGenerations/central-flock/commit/d9fc37033863b62909a475627eca2b67473d4a25))

## [1.9.0](https://github.com/CandeeGenerations/central-flock/compare/v1.8.1...v1.9.0) (2026-12-15)

### Features

* fix revisit chains in bulk from the devotion audit ([#186](https://github.com/CandeeGenerations/central-flock/issues/186)) ([1b8cb4f](https://github.com/CandeeGenerations/central-flock/commit/1b8cb4fff05d90ea6650bf4728d6c838cab055fd))
* flapping flock for every loading indicator ([#185](https://github.com/CandeeGenerations/central-flock/issues/185)) ([dc497cb](https://github.com/CandeeGenerations/central-flock/commit/dc497cbfc6b1f6375e839aafc454259e8d4eaab9))

### Bug Fixes

* modernize legacy web patterns and require a clean legacy scan ([#182](https://github.com/CandeeGenerations/central-flock/issues/182)) ([bea0a23](https://github.com/CandeeGenerations/central-flock/commit/bea0a234da6eff776aede24222bd1a2ffdbd9f2e))
* wrap Messages tabs into a 2x2 grid on phones ([#184](https://github.com/CandeeGenerations/central-flock/issues/184)) ([2e73b49](https://github.com/CandeeGenerations/central-flock/commit/2e73b495190961a6b2b5bee8729a882bfecd657e))

## [1.8.1](https://github.com/CandeeGenerations/central-flock/compare/v1.8.0...v1.8.1) (2026-12-15)

## [1.8.0](https://github.com/CandeeGenerations/central-flock/compare/v1.7.1...v1.8.0) (2026-12-15)

### Features

* **devotions:** plan Passages for a day, show their notes, and fix the pool's row layout ([#177](https://github.com/CandeeGenerations/central-flock/issues/177)) ([e560396](https://github.com/CandeeGenerations/central-flock/commit/e560396095b95a2eed7a42506bf60f1473455204))
* remove switched-off assistants from the Shepherd's Assistant ([#174](https://github.com/CandeeGenerations/central-flock/issues/174)) ([22659f8](https://github.com/CandeeGenerations/central-flock/commit/22659f8e8acd41c611e533385d8cc016ccd70db1))
* **tables:** every paged list gets the size picker and remembers its page, with a lint rule ([#176](https://github.com/CandeeGenerations/central-flock/issues/176)) ([c59e0b9](https://github.com/CandeeGenerations/central-flock/commit/c59e0b944534d45b7e3ac2872dcca23a84acc69e))

### Bug Fixes

* **devotions:** backfill Suggest says when it finds no verse, and reads unnamed quotes ([#178](https://github.com/CandeeGenerations/central-flock/issues/178)) ([20110ff](https://github.com/CandeeGenerations/central-flock/commit/20110ffa7afbbfc6b80e9c94bd77013ec4f5644c))

## [1.7.1](https://github.com/CandeeGenerations/central-flock/compare/v1.7.0...v1.7.1) (2026-12-15)

### Bug Fixes

* **devotions:** add the page-size picker and remember the page on the Backfill table ([5ae9565](https://github.com/CandeeGenerations/central-flock/commit/5ae9565c36f355eb54830277af307191a3a68a18))
* **devotions:** keep the Backfill page's work in the browser across a refresh ([f6d0c40](https://github.com/CandeeGenerations/central-flock/commit/f6d0c4067d6ae43526c1368e93307a3751761b90))

## [1.7.0](https://github.com/CandeeGenerations/central-flock/compare/v1.6.1...v1.7.0) (2026-12-15)

### Features

* backfill missing devotions from their YouTube uploads ([#171](https://github.com/CandeeGenerations/central-flock/issues/171)) ([d393bf9](https://github.com/CandeeGenerations/central-flock/commit/d393bf93a2326fd86b69e7257907ef047498f1bf))

### Bug Fixes

* **staging:** keep staging's own passkeys and sessions across the nightly refresh ([#170](https://github.com/CandeeGenerations/central-flock/issues/170)) ([0cb79c6](https://github.com/CandeeGenerations/central-flock/commit/0cb79c6eb643a81e3ce0772926e39be6632262b4))

## [1.6.1](https://github.com/CandeeGenerations/central-flock/compare/v1.6.0...v1.6.1) (2026-12-14)

### Bug Fixes

* let the OAuth consent page scroll on phones so Allow is reachable ([2419b23](https://github.com/CandeeGenerations/central-flock/commit/2419b2353666f152768864374b46f53b328b9d66))

## [1.6.0](https://github.com/CandeeGenerations/central-flock/compare/v1.5.3...v1.6.0) (2026-12-14)

### Features

* **db:** move home pins onto a tanstack db collection ([#160](https://github.com/CandeeGenerations/central-flock/issues/160)) ([4a77d0d](https://github.com/CandeeGenerations/central-flock/commit/4a77d0d6468c309e8c9663cf1f7d745acf78959d))
* **db:** move rsvp list entries onto tanstack db collections ([#161](https://github.com/CandeeGenerations/central-flock/issues/161)) ([c21ce14](https://github.com/CandeeGenerations/central-flock/commit/c21ce140a00a6b97ba99fddf90c8db7543e44f56))
* **db:** move the people and groups lists to tanstack db collections ([#157](https://github.com/CandeeGenerations/central-flock/issues/157)) ([4aac34f](https://github.com/CandeeGenerations/central-flock/commit/4aac34f16c6d0c83fddfd2bbd77a23618c479569))
* **forms:** move Attendance, Sunday School stats and Fill America forms to TanStack Form ([#153](https://github.com/CandeeGenerations/central-flock/issues/153)) ([f534555](https://github.com/CandeeGenerations/central-flock/commit/f5345556e447f64aeb07844e52bf062678b0e0fa))
* **forms:** move Compose onto TanStack Form and add the form lint rules ([#156](https://github.com/CandeeGenerations/central-flock/issues/156)) ([da597cd](https://github.com/CandeeGenerations/central-flock/commit/da597cd884459cce09c7c30fc219194fcf4db7dc))
* **forms:** move Devotions and Hymns prep forms to TanStack Form ([#155](https://github.com/CandeeGenerations/central-flock/issues/155)) ([a60ea87](https://github.com/CandeeGenerations/central-flock/commit/a60ea87854966c34356f28bd9c3aaeb76569942d))
* **forms:** move People, Groups, RSVP list and template forms to TanStack Form ([#150](https://github.com/CandeeGenerations/central-flock/issues/150)) ([ad3a00e](https://github.com/CandeeGenerations/central-flock/commit/ad3a00eab568cc37c1599dc7f89f89507f797613))
* **forms:** move schedules settings and app settings forms to TanStack Form ([#151](https://github.com/CandeeGenerations/central-flock/issues/151)) ([dc77eca](https://github.com/CandeeGenerations/central-flock/commit/dc77ecad18108620d7253fcf7aa494edc14c3c74))
* **forms:** move Sermons and Special Music forms to TanStack Form ([#152](https://github.com/CandeeGenerations/central-flock/issues/152)) ([3cc5d39](https://github.com/CandeeGenerations/central-flock/commit/3cc5d39b472ae58cb9910c18f18617ff5daa71cb))

### Bug Fixes

* **shell:** stop menus shifting the app, align the top bar, white sidebar ([#162](https://github.com/CandeeGenerations/central-flock/issues/162)) ([e011d3b](https://github.com/CandeeGenerations/central-flock/commit/e011d3b2c2324ffbdef5ac6a6e4230bcb5428136))

## [1.5.3](https://github.com/CandeeGenerations/central-flock/compare/v1.5.2...v1.5.3) (2026-12-14)

## [1.5.2](https://github.com/CandeeGenerations/central-flock/compare/v1.5.1...v1.5.2) (2026-12-13)

### Bug Fixes

* re-place the roll preview's name inputs after the logo loads ([03dd792](https://github.com/CandeeGenerations/central-flock/commit/03dd792db6f05d8f18f34dd4cc8a6c4f337687ba))

## [1.5.1](https://github.com/CandeeGenerations/central-flock/compare/v1.5.0...v1.5.1) (2026-12-11)

### Bug Fixes

* dropping a dragged pin no longer opens it ([8aa940c](https://github.com/CandeeGenerations/central-flock/commit/8aa940c22bf08f8f6d26d7a22cb72af9236ce04e))

## [1.5.0](https://github.com/CandeeGenerations/central-flock/compare/v1.4.0...v1.5.0) (2026-12-11)

### Features

* add Special Music History with undo, redo and Restore to here ([b514d33](https://github.com/CandeeGenerations/central-flock/commit/b514d338df0bfb33da0a3d4401dc9aa220f5f9fd))
* flag generated Passages whose talking points repeat earlier ones ([#145](https://github.com/CandeeGenerations/central-flock/issues/145)) ([fd0bc84](https://github.com/CandeeGenerations/central-flock/commit/fd0bc84d9bb054ed641f17fad4bdedb525afbc06))
* **forms:** adopt TanStack Form and Zod, rebuild the form hooks on it ([8f53e1a](https://github.com/CandeeGenerations/central-flock/commit/8f53e1aa36a84421e3c9686aa5562e2cfb1882f2))
* let Bots read, switch and replace Specials on the Special Music Schedule ([efcdf49](https://github.com/CandeeGenerations/central-flock/commit/efcdf496fde03cc76481c0567930e7851fee4fff))
* let Grok add Passages to the Passage Pool, with a warning for repeated talking points ([#141](https://github.com/CandeeGenerations/central-flock/issues/141)) ([02628dd](https://github.com/CandeeGenerations/central-flock/commit/02628ddb43a24038acfcf5d2a561ca7fbf9932a6))
* pin any page to Home ([#143](https://github.com/CandeeGenerations/central-flock/issues/143)) ([c2d94b4](https://github.com/CandeeGenerations/central-flock/commit/c2d94b4b914b92f3d3de8edd8e6c2043e88aa369))
* shared top bar with page names ([#142](https://github.com/CandeeGenerations/central-flock/issues/142)) ([5da91c2](https://github.com/CandeeGenerations/central-flock/commit/5da91c267f353c76fa2278d298a269e5a8eb4bf7))
* show the week ahead on Home ([#144](https://github.com/CandeeGenerations/central-flock/issues/144)) ([71ca351](https://github.com/CandeeGenerations/central-flock/commit/71ca35124f46c5cce60e2a54dda1c052b8d92f9e))

### Bug Fixes

* bring a Special back as a one-off when its service time was deleted since ([0dea8c5](https://github.com/CandeeGenerations/central-flock/commit/0dea8c5b643f955bee7629af28bb60192bbb9d0a))
* hide calendar events for church services in week ahead ([#149](https://github.com/CandeeGenerations/central-flock/issues/149)) ([9d9be04](https://github.com/CandeeGenerations/central-flock/commit/9d9be04e1971e10f7d828a833ba9f3cd09875db3))
* hide church service events in Week Ahead by service name ([#154](https://github.com/CandeeGenerations/central-flock/issues/154)) ([5f8e3d9](https://github.com/CandeeGenerations/central-flock/commit/5f8e3d97ee39ef27914d1221cb2e56f924ad9866))
* **music-schedule:** fit the service editor to narrow screens and put its fields on cards ([#147](https://github.com/CandeeGenerations/central-flock/issues/147)) ([2c0ccb8](https://github.com/CandeeGenerations/central-flock/commit/2c0ccb88c2992e41c70aae840ac0672e6e10cba2))
* re-derive a put-back Special's status from the local date, as the roll-over does ([0bd4fdf](https://github.com/CandeeGenerations/central-flock/commit/0bd4fdf344222b4075e66c6e08bb1ccb005d576a))
* **tables:** line up the pagination footer and drop the stray bottom border ([#146](https://github.com/CandeeGenerations/central-flock/issues/146)) ([0779b56](https://github.com/CandeeGenerations/central-flock/commit/0779b564c9b3c0437c75cc61daddf5bde050ae4c))
* **ui:** stop dialogs growing when a writing extension attaches to a field ([#148](https://github.com/CandeeGenerations/central-flock/issues/148)) ([834cf82](https://github.com/CandeeGenerations/central-flock/commit/834cf82b8c277caed348f2428d61071000a3cf36))
* undo puts back a sheet a Bot's switch or new song moved ([464ca10](https://github.com/CandeeGenerations/central-flock/commit/464ca1097ca895e84a44fe4b25b31cb266dca2c2))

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
