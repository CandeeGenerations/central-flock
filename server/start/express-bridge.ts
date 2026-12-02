import {createApp} from '../app.js'

// Under TanStack Start, Nitro hands /api, /webhooks and /uploads to the same Express app the legacy
// entry uses (vite.start.config.ts registers this with format: 'node'). Endpoints move out of Express
// into server functions and server routes in Phase 4 step 3; until then this keeps every path,
// method and header exactly as it is.
export default createApp({serveClient: false})
