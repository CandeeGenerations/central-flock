import {AuthGate} from '@/components/app-shell'
import {EnvBar} from '@/components/env-bar'
import {installPreloadRecovery} from '@/lib/preload-recovery'
import {authQueries} from '@/lib/queries/auth'
import {ReactRouterBridge} from '@/lib/react-router-bridge'
import {Sentry} from '@/lib/sentry'
import {ThemeProvider} from '@/lib/theme-context'
import {Outlet, createFileRoute} from '@tanstack/react-router'
import {useEffect} from 'react'

// The app around every page (docs/conventions/routes.md): the environment bar, the theme, the login
// gate and the shell. Client-only, like the SPA it replaces. Pathless, so its children's paths start
// at the root: src/routes/_app/people/index.tsx is /people.
export const Route = createFileRoute('/_app')({
  ssr: false,
  // The shell is on every page: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  // Whether this browser is signed in, for the page loaders (preloadQuery skips them when it isn't).
  // The login gate reads the same query, so this costs no extra request.
  beforeLoad: async ({context}) => {
    const status = await context.queryClient.ensureQueryData(authQueries.status()).catch(() => undefined)
    return {signedIn: !!status && (!status.authRequired || status.authenticated)}
  },
  component: AppLayoutRoute,
})

let preloadRecoveryInstalled = false

function AppLayoutRoute() {
  useEffect(() => {
    if (preloadRecoveryInstalled) return
    preloadRecoveryInstalled = true
    installPreloadRecovery()
  }, [])

  return (
    <>
      <EnvBar />
      <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
        <ThemeProvider>
          <ReactRouterBridge>
            <AuthGate>
              <Outlet />
            </AuthGate>
          </ReactRouterBridge>
        </ThemeProvider>
      </Sentry.ErrorBoundary>
    </>
  )
}

function ErrorFallback() {
  return (
    <div style={{padding: 40, fontFamily: 'system-ui', textAlign: 'center'}}>
      <h1 style={{fontSize: 20, marginBottom: 8}}>Something went wrong</h1>
      <p style={{color: '#666', marginBottom: 16}}>The error has been reported. Try reloading.</p>
      <button onClick={() => window.location.reload()} style={{padding: '8px 16px', cursor: 'pointer'}}>
        Reload
      </button>
    </div>
  )
}
