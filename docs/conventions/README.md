# Conventions

One short file per area. Each says what to use, shows one example from the codebase, and lists
what not to do. Where a rule can be checked, a lint rule in `.oxlintrc.json` fails `pnpm lint` and
its message points back here. CLAUDE.md links each file under "Key Patterns".

| File                                             | Covers                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------- |
| [outbound-calls.md](./outbound-calls.md)         | Anything that leaves the app, and the sandbox hard stop. Lint-enforced.   |
| [seed-data.md](./seed-data.md)                   | Fake data for test copies: what a new table or feature adds.              |
| [schedulers.md](./schedulers.md)                 | Background jobs, boot-time recovery, and the one-replica rule.            |
| [data-loading.md](./data-loading.md)             | TanStack Query reads: one `queryOptions` factory per query, per section.  |
| [server-functions.md](./server-functions.md)     | Start server functions and server routes; the login and error middleware. |
| [routes.md](./routes.md)                         | TanStack Router file routes: search params, loaders, porting a section.   |
| [deploy-and-staging.md](./deploy-and-staging.md) | How code reaches production: `staging`, releases and PR environments.     |
| [pr-screenshots.md](./pr-screenshots.md)         | Screenshots in PR descriptions for visible changes, hosted on a branch.   |
| [hotkeys.md](./hotkeys.md)                       | Keyboard shortcuts with TanStack Hotkeys. Lint-enforced.                  |
| [devtools.md](./devtools.md)                     | The TanStack Devtools panel, dev builds only.                             |
| [pacer.md](./pacer.md)                           | Debounced values and work with TanStack Pacer.                            |
| [tables.md](./tables.md)                         | List tables with the shared DataTable (TanStack Table). Lint-enforced.    |
| [forms.md](./forms.md)                           | Forms with TanStack Form and Zod, and the autosave/unsaved hooks.         |
| [db-collections.md](./db-collections.md)         | TanStack DB collections for list pages edited in place.                   |
| [ui-components.md](./ui-components.md)           | Shared UI components instead of hand-rolled HTML. Partly lint-enforced.   |
| [modern-web.md](./modern-web.md)                 | Current web platform features; the legacy scan in `pnpm lint`.            |
| [confirmations.md](./confirmations.md)           | Confirm Buttons (press twice) and the few Confirm Dialogs. Lint-enforced. |

These files came with the TanStack phases ([plans/tanstack-migration.md](../../plans/tanstack-migration.md),
decision 25).

## Adding a convention

When a new library or pattern becomes the default, it gets three things in the same change:

1. a file here, in the same shape as the others;
2. a one-line pointer in CLAUDE.md → "Key Patterns";
3. a lint rule, where one can catch the drift.
