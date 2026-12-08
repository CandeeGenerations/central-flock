// A coloured bar across the top of every page in any copy that isn't production, so a copy can't
// be mistaken for the real app. The build decides which (vite.config.ts → VITE_ENV_BAR):
//   staging     red    Railway staging (IS_STAGING=true): a copy of real data (RUNBOOK.md)
//   preview     blue   a Railway PR environment: fake seed data, one per feature branch
//   development green  the local Vite dev server (`pnpm dev`)
// Production builds set nothing, and the bar doesn't render.

export type EnvBarKind = 'staging' | 'preview' | 'development'

const BUILD_KIND = import.meta.env.VITE_ENV_BAR as EnvBarKind | undefined
const KIND: EnvBarKind | undefined = BUILD_KIND ?? (import.meta.env.DEV ? 'development' : undefined)
const BRANCH = import.meta.env.VITE_ENV_BAR_BRANCH as string | undefined

const BARS: Record<EnvBarKind, {className: string; label: string; title: string}> = {
  staging: {className: 'bg-red-600', label: 'STAGING · copy of real data · nothing is sent', title: 'Staging'},
  preview: {
    className: 'bg-blue-600',
    label: `PREVIEW${BRANCH ? ` · ${BRANCH}` : ''} · fake data · nothing is sent`,
    title: 'Preview',
  },
  development: {className: 'bg-green-700', label: 'DEVELOPMENT · local dev server', title: 'Dev'},
}

/** For the TanStack Start document shell (routes/__root.tsx), which sets these itself. */
export const ENV_BAR_KIND = KIND
export const ENV_BAR_TITLE_PREFIX = KIND ? `[${BARS[KIND].title}] ` : ''

/** Marks <html data-env-bar> (which reserves the bar's space in index.css) and the tab title. */
export function installEnvBarMarker(): void {
  if (!KIND) return
  document.documentElement.dataset.envBar = KIND
  document.title = `[${BARS[KIND].title}] ${document.title}`
}

export function EnvBar() {
  if (!KIND) return null
  const bar = BARS[KIND]
  return (
    <div
      role="status"
      className={`fixed inset-x-0 top-0 z-[60] flex h-(--env-bar-h) items-end justify-center pt-[env(safe-area-inset-top)] text-white print:hidden ${bar.className}`}
    >
      <span className="flex h-6 min-w-0 items-center truncate px-3 text-xs font-semibold tracking-wide">
        {bar.label}
      </span>
    </div>
  )
}
