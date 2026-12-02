import App from '@/App'
import {EnvBar} from '@/components/env-bar'
import {installPreloadRecovery} from '@/lib/preload-recovery'
import {Sentry} from '@/lib/sentry'
import {createFileRoute} from '@tanstack/react-router'
import {useEffect} from 'react'

// Every path the port hasn't reached yet: renders the legacy React Router app exactly as
// src/main.tsx does. Client-only (ssr: false), like the legacy SPA. As each section gets its own
// file route (Phase 4 step 4), it stops landing here; when nothing does, this route goes (step 5).
export const Route = createFileRoute('/$')({
  ssr: false,
  component: LegacyApp,
})

let preloadRecoveryInstalled = false

function LegacyApp() {
  useEffect(() => {
    if (preloadRecoveryInstalled) return
    preloadRecoveryInstalled = true
    installPreloadRecovery()
  }, [])

  return (
    <>
      <EnvBar />
      <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
        <App />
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
