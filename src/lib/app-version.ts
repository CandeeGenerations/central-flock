import {ENV_BAR_KIND} from '@/components/env-bar'

// The app's version, shown at the foot of the sidebar. The build sets both (vite.config.ts):
//   VITE_APP_VERSION  package.json's version, which cgen-release-bot bumps on each release
//   VITE_APP_COMMIT   the deployed commit (Railway's RAILWAY_GIT_COMMIT_SHA, short), when there is one
// Every environment links to the GitHub Release of that version. Production shows just the release
// ("v1.0.1"). Staging, PR environments and the dev server may run commits made after it, so they
// add the commit ("v1.0.1 · 46bc5e5"), and the tooltip names it.

const REPO = 'https://github.com/CandeeGenerations/central-flock'

export const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.0.0'
export const APP_COMMIT = import.meta.env.VITE_APP_COMMIT as string | undefined

export interface AppVersionInfo {
  /** "v1.0.1", or "v1.0.1 · 46bc5e5" outside production. */
  label: string
  /** The GitHub Release of the version. */
  href: string
  /** The tooltip. */
  title: string
}

export function appVersionInfo(
  version: string = APP_VERSION,
  commit: string | undefined = APP_COMMIT,
  released: boolean = !ENV_BAR_KIND,
): AppVersionInfo {
  const href = `${REPO}/releases/tag/v${version}`
  if (released) return {label: `v${version}`, href, title: `Central Flock v${version}`}
  return {
    label: commit ? `v${version} · ${commit}` : `v${version}`,
    href,
    title: commit ? `Build of commit ${commit}, at or after v${version}` : `Local build, at or after v${version}`,
  }
}
