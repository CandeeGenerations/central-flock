import {definePlugin} from 'nitro'

// The Nitro side of the one start-up hook (server/startup.ts): boot tasks, then the schedulers and
// send queue, unless this is a sandbox. Nitro holds requests until plugins finish, and runStartup()
// guards itself, so a dev reload can't start a second copy.
//
// `vite build` also boots this server to prerender the SPA shell. That must not touch the database
// (on Railway the volume isn't mounted during the build) or start timers that keep the build from
// exiting, so the build script sets CENTRAL_FLOCK_BUILDING=1 and the hook is only imported at run time.
export default definePlugin(async () => {
  if (process.env.CENTRAL_FLOCK_BUILDING === '1') return
  const {runStartup} = await import('../startup.js')
  try {
    runStartup()
  } catch (error) {
    // A throw here doesn't stop Nitro: it keeps listening and answers every request 500. Exit, so the
    // deploy fails visibly (e.g. sign-in not configured, ADR 0046) instead of looking healthy.
    console.error('Start-up failed; exiting.', error)
    process.exit(1)
  }
})
