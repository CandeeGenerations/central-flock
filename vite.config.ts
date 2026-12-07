import {sentryVitePlugin} from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import {defineConfig} from 'vite'

// Source maps are uploaded to Sentry on build when SENTRY_AUTH_TOKEN is set.
// Run as: SENTRY_RELEASE=$(git rev-parse --short HEAD) pnpm build
const sentryEnabled = Boolean(process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG)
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

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    sentryEnabled
      ? sentryVitePlugin({
          org: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT_WEB ?? 'central-flock-web',
          authToken: process.env.SENTRY_AUTH_TOKEN,
          release: {name: sentryRelease},
          // The maps carry the full frontend source, and express.static would serve them to anyone
          // who appends .map to a bundle URL, so they're deleted once Sentry has them.
          sourcemaps: {assets: './dist/**', filesToDeleteAfterUpload: ['./dist/**/*.map']},
          // The upload report is ~20 lines of debug-id tables on every deploy
          // and nobody reads it; failures still surface as build errors.
          silent: true,
          telemetry: false,
        })
      : null,
  ],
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
    // Source maps only for the Sentry upload ('hidden': not referenced from the bundle), which deletes
    // them afterwards. Without Sentry (PR environments, local builds) none are produced.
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
