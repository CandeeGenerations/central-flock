import {createApp} from '../app.js'

// Under TanStack Start, Nitro hands /api and /uploads to the same Express app the legacy entry uses
// (vite.start.config.ts registers this with format: 'node'). /webhooks moved to Start server routes
// in Phase 4 step 3 (src/routes/webhooks/); /api sections move to server functions one PR at a time,
// and until each does this keeps its every path, method and header exactly as it is.
export default createApp({serveClient: false})
