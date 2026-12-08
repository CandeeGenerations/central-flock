import {createFileRoute} from '@tanstack/react-router'

// Any other /api path: a JSON 404, rather than the app shell, for a caller that still uses an old
// Express URL. The app's own data goes through server functions (/_serverFn).
export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      ANY: () =>
        new Response(JSON.stringify({error: 'Not found'}), {
          status: 404,
          headers: {'Content-Type': 'application/json; charset=utf-8'},
        }),
    },
  },
})
