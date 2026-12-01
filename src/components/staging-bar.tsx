// The staging environment is a sandbox holding a copy of production's real data
// (RUNBOOK.md → Load real data into staging). Railway sets IS_STAGING=true there, and the build
// turns it into VITE_IS_STAGING (vite.config.ts), so the bar can't be confused with production.

export const IS_STAGING = import.meta.env.VITE_IS_STAGING === 'true'

/** Marks <html data-staging> (which reserves the bar's space in index.css) and the tab title. */
export function installStagingMarker(): void {
  if (!IS_STAGING) return
  document.documentElement.dataset.staging = 'true'
  document.title = `[Staging] ${document.title}`
}

export function StagingBar() {
  if (!IS_STAGING) return null
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[60] flex h-(--staging-bar-h) items-end justify-center bg-red-600 pt-[env(safe-area-inset-top)] text-white print:hidden"
    >
      <span className="flex h-6 items-center text-xs font-semibold tracking-wide">
        STAGING · copy of real data · nothing is sent
      </span>
    </div>
  )
}
