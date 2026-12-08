import {ENV_BAR_KIND} from '@/components/env-bar'

// The app's version, shown at the foot of the sidebar. The build sets both (vite.config.ts):
//   VITE_APP_VERSION  package.json's version, which cgen-release-bot bumps on each release
//   VITE_APP_COMMIT   the deployed commit (Railway's RAILWAY_GIT_COMMIT_SHA, short), when there is one
// Production shows the release ("v1.0.1") and links to its GitHub Release. Staging, PR environments
// and the dev server run code that isn't released yet, so they add the commit ("v1.0.1 · 46bc5e5")
// and link to it.

const REPO = 'https://github.com/CandeeGenerations/central-flock'

export const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.0.0'
export const APP_COMMIT = import.meta.env.VITE_APP_COMMIT as string | undefined

export interface AppVersionInfo {
  /** "v1.0.1", or "v1.0.1 · 46bc5e5" outside production. */
  label: string
  /** The GitHub Release, or the commit outside production; undefined when neither is known. */
  href: string | undefined
  /** The tooltip. */
  title: string
}

export function appVersionInfo(
  version: string = APP_VERSION,
  commit: string | undefined = APP_COMMIT,
  released: boolean = !ENV_BAR_KIND,
): AppVersionInfo {
  if (released) {
    return {label: `v${version}`, href: `${REPO}/releases/tag/v${version}`, title: `Central Flock v${version}`}
  }
  return {
    label: commit ? `v${version} · ${commit}` : `v${version}`,
    href: commit ? `${REPO}/commit/${commit}` : undefined,
    title: commit ? `Unreleased build of commit ${commit}, after v${version}` : `Unreleased build, after v${version}`,
  }
}
