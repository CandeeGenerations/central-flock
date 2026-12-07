import {sentryVitePlugin} from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import {readFileSync} from 'node:fs'
import path from 'path'
import {type Plugin, defineConfig} from 'vite'

// Source maps are uploaded to Sentry on build when SENTRY_AUTH_TOKEN is set.
// Run as: SENTRY_RELEASE=$(git rev-parse --short HEAD) pnpm build
export const sentryEnabled = Boolean(process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG)
// On Railway nothing sets the release or environment for the build, so default them from the
// deployed commit and the environment. A PR environment inherits production's SENTRY_ENVIRONMENT,
// so its own Railway name wins, as on the server (server/lib/preview-env.ts).
const sentryRelease = process.env.SENTRY_RELEASE ?? process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7)
const webRelease = process.env.VITE_SENTRY_RELEASE ?? sentryRelease
const railwayEnvironment = process.env.RAILWAY_ENVIRONMENT_NAME
const previewEnvironment = railwayEnvironment && railwayEnvironment !== 'production' ? railwayEnvironment : undefined
const webEnvironment = process.env.VITE_SENTRY_ENVIRONMENT ?? previewEnvironment ?? process.env.SENTRY_ENVIRONMENT
// Red bar on staging (Railway's IS_STAGING=true), blue on a PR environment (any other
// non-production Railway environment), labelled with its branch when Railway provides one.
const envBar = process.env.IS_STAGING === 'true' ? 'staging' : previewEnvironment ? 'preview' : undefined
const previewBranch = process.env.RAILWAY_GIT_BRANCH ?? previewEnvironment

/**
 * Uploads the client source maps to Sentry's web project, when SENTRY_AUTH_TOKEN and SENTRY_ORG are
 * set (they are on Railway production, sealed). Shared with vite.start.config.ts, which passes its
 * own output folder.
 */
export function sentryUploadPlugin(assets: string) {
  if (!sentryEnabled) return null
  return sentryVitePlugin({
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT_WEB ?? 'central-flock-web',
    authToken: process.env.SENTRY_AUTH_TOKEN,
    release: {name: sentryRelease},
    // The maps carry the full frontend source, and the server would hand them to anyone who appends
    // .map to a bundle URL, so they're deleted once Sentry has them. `assets` ends in /**.
    sourcemaps: {assets, filesToDeleteAfterUpload: [`${assets}/*.map`]},
    // The upload report is ~20 lines of debug-id tables on every deploy
    // and nobody reads it; failures still surface as build errors.
    silent: true,
    telemetry: false,
  })
}

/**
 * The legacy build has no TanStack Start compiler, so a server function would ship its server code
 * to the browser. Every `*.functions.ts` module becomes a stub whose exports throw; nothing calls
 * them, since `viaServerFn` (src/lib/server-fn.ts) takes the Express route outside the Start build.
 * Also used by vitest. Goes with the legacy build in Phase 4 step 5.
 */
export function stubServerFunctions(): Plugin {
  return {
    name: 'central-flock:stub-server-functions',
    enforce: 'pre',
    load(id) {
      const file = id.split('?')[0]
      if (!file.endsWith('.functions.ts')) return null
      const names = [...readFileSync(file, 'utf8').matchAll(/^export const (\w+)/gm)].map((m) => m[1])
      const stub = (name: string) =>
        `export const ${name} = () => Promise.reject(new Error('${name} is a server function; it needs the TanStack Start build'))`
      return names.map(stub).join('\n')
    },
  }
}

export default defineConfig({
  plugins: [stubServerFunctions(), react(), tailwindcss(), sentryUploadPlugin('./dist/**')],
  define: {
    // Which environment bar to show (src/components/env-bar.tsx); local dev is detected at runtime.
    ...(envBar ? {'import.meta.env.VITE_ENV_BAR': JSON.stringify(envBar)} : {}),
    ...(envBar === 'preview' && previewBranch
      ? {'import.meta.env.VITE_ENV_BAR_BRANCH': JSON.stringify(previewBranch)}
      : {}),
    ...(webRelease ? {'import.meta.env.VITE_SENTRY_RELEASE': JSON.stringify(webRelease)} : {}),
    ...(webEnvironment ? {'import.meta.env.VITE_SENTRY_ENVIRONMENT': JSON.stringify(webEnvironment)} : {}),
  },
  build: {
    // Source maps only for the Sentry upload, which deletes them afterwards (see sentryUploadPlugin).
    sourcemap: sentryEnabled ? 'hidden' : false,
    rollupOptions: {
      output: {
        // Group the lazy pages into one chunk per sub-app rather than one per page, so
        // opening any devotions page fetches the devotions cluster once instead of a
        // round trip per navigation within it. There is no service worker (see
        // docs/adr/0036-ios-relaunch-restore-not-prevent.md), so every chunk boundary is
        // a real tunnel request the first time it is crossed.
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts') || id.includes('d3-')) return 'charts'
            return undefined
          }
          const match = id.match(/\/src\/pages\/([^/]+)\//)
          if (!match) return undefined
          const cluster = match[1]
          if (cluster === 'schedules-settings' || cluster === 'attendance-settings') return 'settings-panes'
          return `page-${cluster}`
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: true,
    allowedHosts: ['flock.cgen.cc'],
    // API_TARGET points a sandbox front end at a sandbox server.
    proxy: {
      '/api': process.env.API_TARGET ?? 'http://localhost:5172',
      '/uploads': process.env.API_TARGET ?? 'http://localhost:5172',
    },
  },
})
