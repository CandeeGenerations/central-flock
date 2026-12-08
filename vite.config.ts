import {sentryVitePlugin} from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import {tanstackStart} from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import {nitro} from 'nitro/vite'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {defineConfig} from 'vite'

// TanStack Start in SPA mode (plans/tanstack-migration.md, Phase 4; ADR 0044). One Node process:
// Nitro serves the pages, Start serves everything else: server functions (/_serverFn), server routes
// under /api (login, the CSV downloads, the Connections OAuth callback), /webhooks and /uploads, and
// the start-up plugin runs the schedulers once.
//
//   pnpm dev     dev server on port 5173
//   pnpm build   → .output/  (pnpm start runs .output/server/index.mjs)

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
// non-production Railway environment), labelled with its branch when Railway provides one. PR
// environments copy staging's variables (it's their base environment), IS_STAGING included, so the
// red bar also needs the environment to be staging itself.
const isStaging = process.env.IS_STAGING === 'true' && railwayEnvironment === 'staging'
const envBar = isStaging ? 'staging' : previewEnvironment ? 'preview' : undefined
const previewBranch = process.env.RAILWAY_GIT_BRANCH ?? previewEnvironment
// The version in the sidebar (src/lib/app-version.ts): package.json's, which cgen-release-bot bumps
// on each release (RUNBOOK.md → Releasing), and the deployed commit where Railway provides it.
const appVersion = (JSON.parse(readFileSync('./package.json', 'utf8')) as {version: string}).version
const appCommit = process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7)

/**
 * Uploads the client source maps to Sentry's web project, when SENTRY_AUTH_TOKEN and SENTRY_ORG are
 * set (they are on Railway production, sealed). The client build lands in .output/public.
 */
function sentryUploadPlugin(assets: string) {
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

export default defineConfig({
  plugins: [
    // Must come before react().
    tanstackStart({spa: {enabled: true}}),
    nitro({
      // Start renders the pages; Nitro has no HTML template of its own to serve.
      renderer: false,
      // Keep Sentry a real package in .output/server/node_modules instead of bundling it: pnpm start
      // preloads server/lib/sentry.ts, and the bundle must share that client.
      traceDeps: ['@sentry/node*'],
      plugins: ['./server/start/startup-plugin.ts'],
    }),
    react(),
    tailwindcss(),
    // Web source maps → Sentry.
    sentryUploadPlugin('./.output/public/**'),
  ],
  define: {
    // Which environment bar to show (src/components/env-bar.tsx); local dev is detected at runtime.
    ...(envBar ? {'import.meta.env.VITE_ENV_BAR': JSON.stringify(envBar)} : {}),
    ...(envBar === 'preview' && previewBranch
      ? {'import.meta.env.VITE_ENV_BAR_BRANCH': JSON.stringify(previewBranch)}
      : {}),
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
    ...(appCommit ? {'import.meta.env.VITE_APP_COMMIT': JSON.stringify(appCommit)} : {}),
    ...(webRelease ? {'import.meta.env.VITE_SENTRY_RELEASE': JSON.stringify(webRelease)} : {}),
    ...(webEnvironment ? {'import.meta.env.VITE_SENTRY_ENVIRONMENT': JSON.stringify(webEnvironment)} : {}),
  },
  resolve: {
    alias: {'@': path.resolve(import.meta.dirname, './src')},
  },
  // 5173 as before Start: the docs and the local OAuth callback (server/lib/mcp-client/oauth.ts) use it.
  server: {host: true, port: 5173, strictPort: true, allowedHosts: ['flock.cgen.cc']},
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
