import {defineHandler} from 'nitro/h3'
import {fetchService} from 'nitro/services'

// Under TanStack Start, Nitro sends /api/** to the Express app (express-bridge.ts). The /api paths
// that have moved to Start server routes (vite.start.config.ts → startApiPaths) are more specific
// routes that win over /api/**, and they come here: hand the request to Start, exactly as Nitro's
// catch-all renderer does for every other path.
export default defineHandler((event) => fetchService('ssr', event.req))
