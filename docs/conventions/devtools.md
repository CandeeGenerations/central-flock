# TanStack Devtools

`pnpm dev` shows the **TanStack Devtools** button in the bottom-right corner: one panel with tabs for
Query (cache, keys, refetches), Router (matches, search params, loaders), Pacer and Hotkeys
(registered shortcuts by `meta.name`). Added in Phase 5 of
[plans/tanstack-migration.md](../../plans/tanstack-migration.md).

## Use

- **The panel lives in `src/components/dev-tools.tsx`.** A library that ships a devtools plugin is added
  to its `plugins` list there, pinned to the version that matches the library.
- **It loads in dev builds only.** `src/routes/__root.tsx` imports it lazily behind
  `import.meta.env.DEV`, inside `<ClientOnly>`. The production build replaces `import.meta.env.DEV`
  with `false` and drops the import, so no devtools package ships to Railway.
- The devtools packages are **devDependencies**.

```tsx
// src/routes/__root.tsx
const DevTools = import.meta.env.DEV ? lazy(() => import('@/components/dev-tools')) : null
```

## Don't

- Import a devtools package anywhere but `src/components/dev-tools.tsx`.
- Gate it on anything but `import.meta.env.DEV` (staging and PR environments run the production build
  and must not show it).
- Render `ReactQueryDevtools` or `TanStackRouterDevtools` on their own; add their panels to the one
  `TanStackDevtools`.
