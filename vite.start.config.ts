import tailwindcss from '@tailwindcss/vite'
import {tanstackStart} from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import {nitro} from 'nitro/vite'
import {defineConfig} from 'vite'

import legacy, {sentryEnabled, sentryUploadPlugin} from './vite.config'

// TanStack Start in SPA mode (plans/tanstack-migration.md, Phase 4; ADR 0044): the app's only build
// since Phase 4 step 4 (vite.config.ts now only supplies the shared settings imported below, until
// step 5 removes it). One Node process: Nitro serves the pages, Start serves
// /webhooks (server routes in src/routes/webhooks/) and server functions (/_serverFn), /api and
// /uploads go to the in-process Express app, and the start-up plugin runs the schedulers once.
//
//   pnpm dev     dev server with both halves on one port
//   pnpm build   → .output/  (pnpm start runs .output/server/index.mjs)
// /webhooks left Express in Phase 4 step 3; /api leaves section by section (server functions, plus
// server routes for the CSV downloads in startApiPaths), /uploads stays a server route.
const expressPaths = ['/api/**', '/uploads/**']
// Paths under /api that Start serves (server routes in src/routes/api/). More specific than /api/**,
// so Nitro's router picks these first and hands the request to Start (server/start/start-bridge.ts).
const startApiPaths = ['/api/people/export', '/api/groups/:id/export']

export default defineConfig({
  plugins: [
    // Must come before react().
    tanstackStart({spa: {enabled: true}}),
    nitro({
      // Start renders the pages; Nitro has no HTML template of its own to serve.
      renderer: false,
      // Keep these as real packages in .output/server/node_modules instead of bundling them.
      // pnpm start preloads server/lib/sentry.ts, which hooks express as it loads; a bundled
      // Express can't be hooked, and every request would be traced as a bare `GET` with no route
      // or middleware spans. (Errors are reported either way: the client lives on globalThis.)
      traceDeps: ['@sentry/node*', 'express'],
      plugins: ['./server/start/startup-plugin.ts'],
      // lazy: Express (and the database it opens) loads on the first matching request, never while
      // the build prerenders the shell.
      handlers: [
        ...expressPaths.map((route) => ({
          route,
          handler: './server/start/express-bridge.ts',
          format: 'node' as const,
          lazy: true,
        })),
        ...startApiPaths.map((route) => ({route, handler: './server/start/start-bridge.ts', lazy: true})),
      ],
    }),
    react(),
    tailwindcss(),
    // Web source maps → Sentry, as the legacy build does; the client build lands in .output/public.
    sentryUploadPlugin('./.output/public/**'),
  ],
  // Same build-time values (environment bar, Sentry release and environment) and `@` alias as the legacy app,
  // plus the flag that sends src/lib/*-api.ts functions to their server functions (src/lib/server-fn.ts).
  define: {...legacy.define, 'import.meta.env.TANSTACK_START': 'true'},
  resolve: legacy.resolve,
  server: {host: legacy.server?.host, allowedHosts: legacy.server?.allowedHosts},
  // Source maps only for the Sentry upload ('hidden': not referenced from the bundle), which deletes
  // them afterwards. Without Sentry (PR environments, local builds) none are produced.
  build: {sourcemap: sentryEnabled ? 'hidden' : false},
  environments: {
    ssr: {
      build: {
        rolldownOptions: {
          // The server routes and server functions import server code (and through it the database,
          // which opens on import) lazily. Without this, Rolldown can put a shared helper in the
          // database's chunk, and loading the router to prerender the shell would open the database
          // at build time. Modules run in source order, so only a request that needs one opens it.
          output: {strictExecutionOrder: true},
        },
      },
    },
  },
})
