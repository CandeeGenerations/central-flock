import tailwindcss from '@tailwindcss/vite'
import {tanstackStart} from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import {nitro} from 'nitro/vite'
import {defineConfig} from 'vite'

import legacy, {sentryUploadPlugin} from './vite.config'

// TanStack Start in SPA mode (plans/tanstack-migration.md, Phase 4; ADR 0044), built beside the legacy
// Vite + Express app until the port is done. One Node process: Nitro serves the pages and hands
// /api, /webhooks and /uploads to the in-process Express app, and the start-up plugin runs the
// schedulers once.
//
//   pnpm dev:start     dev server with both halves on one port
//   pnpm build:start   → .output/  (node .output/server/index.mjs)
const expressPaths = ['/api/**', '/webhooks/**', '/uploads/**']

export default defineConfig({
  plugins: [
    // Must come before react().
    tanstackStart({spa: {enabled: true}}),
    nitro({
      // Start renders the pages. Without this Nitro would pick up the legacy index.html as its template.
      renderer: false,
      // Keep these as real packages in .output/server/node_modules instead of bundling them.
      // start:start preloads server/lib/sentry.ts, which hooks express as it loads; a bundled
      // Express can't be hooked, and every request would be traced as a bare `GET` with no route
      // or middleware spans. (Errors are reported either way: the client lives on globalThis.)
      traceDeps: ['@sentry/node*', 'express'],
      plugins: ['./server/start/startup-plugin.ts'],
      // lazy: Express (and the database it opens) loads on the first matching request, never while
      // the build prerenders the shell.
      handlers: expressPaths.map((route) => ({
        route,
        handler: './server/start/express-bridge.ts',
        format: 'node',
        lazy: true,
      })),
    }),
    react(),
    tailwindcss(),
    // Web source maps → Sentry, as the legacy build does; the client build lands in .output/public.
    sentryUploadPlugin('./.output/public/**'),
  ],
  // Same build-time values (environment bar, Sentry release and environment) and `@` alias as the legacy app.
  define: legacy.define,
  resolve: legacy.resolve,
  server: {host: legacy.server?.host, allowedHosts: legacy.server?.allowedHosts},
  build: {sourcemap: 'hidden'},
})
