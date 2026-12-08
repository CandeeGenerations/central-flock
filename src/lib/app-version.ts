import {ENV_BAR_KIND, type EnvBarKind} from '@/components/env-bar'

// The app's version, shown at the foot of the sidebar. The build sets both (vite.config.ts):
//   VITE_APP_VERSION  package.json's version, which cgen-release-bot bumps on each release
//   VITE_APP_COMMIT   the deployed commit (Railway's RAILWAY_GIT_COMMIT_SHA, short), when there is one
// Production shows the release ("v1.0.1"). Every copy adds the commit it runs ("v1.0.1 · 46bc5e5").
// Production and staging link to the GitHub Release; a PR environment, which runs its branch's
// latest commit, links to that commit (as does the dev server, when it knows one).

const REPO = 'https://github.com/CandeeGenerations/central-flock'

export const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.0.0'
export const APP_COMMIT = import.meta.env.VITE_APP_COMMIT as string | undefined

export interface AppVersionInfo {
  /** "v1.0.1", or "v1.0.1 · 46bc5e5" outside production. */
  label: string
  /** The GitHub Release, or the commit in a PR environment. */
  href: string
  /** The tooltip. */
  title: string
}

/** `kind` is the environment's bar kind (components/env-bar.tsx); production's is null. */
export function appVersionInfo(
  version: string = APP_VERSION,
  commit: string | undefined = APP_COMMIT,
  kind: EnvBarKind | null = ENV_BAR_KIND ?? null,
): AppVersionInfo {
  const release = `${REPO}/releases/tag/v${version}`
  if (!kind) return {label: `v${version}`, href: release, title: `Central Flock v${version}`}
  if (!commit) return {label: `v${version}`, href: release, title: `Local build, at or after v${version}`}
  const label = `v${version} · ${commit}`
  if (kind === 'staging') return {label, href: release, title: `Commit ${commit}, at or after v${version}`}
  return {label, href: `${REPO}/commit/${commit}`, title: `Commit ${commit}, after v${version}`}
}
