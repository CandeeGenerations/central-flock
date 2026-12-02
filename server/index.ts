// Sentry is preloaded via Node's --import flag (see package.json scripts), so Sentry.init runs
// before http/express load and its instrumentation can hook them.
import {createApp} from './app.js'
import {runStartup} from './startup.js'

// The legacy Express entry: builds the app, runs the one start-up hook, then listens.
// Under TanStack Start the same app is mounted by Nitro instead (server/start/).
const PORT = process.env.PORT || 5172
const app = createApp({serveClient: true})

runStartup()

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
