// Client side of server functions (docs/conventions/server-functions.md). A section moves an
// `src/lib/*-api.ts` function from `request('/api/...')` to a server function without changing its
// name, signature or return type, so the queryOptions factories and their callers don't change:
//
//   export function fetchHome(): Promise<HomeResponse> {
//     return viaServerFn(() => getHome(), () => request<HomeResponse>('/home'))
//   }
//
// Errors read as they did from request(): serverFnFetch below runs for every server-function call
// (src/start.ts registers it), and the server side (server/start/server-fn.ts) keeps the messages.

/**
 * True in the TanStack Start build (vite.start.config.ts defines it). The legacy Vite build has no
 * server functions (its vite.config.ts stubs every `*.functions.ts` module), so there a function keeps
 * calling Express until Express goes in Phase 4 step 5.
 */
export const isStartBuild = import.meta.env.TANSTACK_START === true

/** Call the server function under Start, the legacy Express route otherwise. */
export function viaServerFn<T>(serverFn: () => Promise<T>, legacy: () => Promise<T>): Promise<T> {
  return isStartBuild ? serverFn() : legacy()
}

// Statuses that mean the request never reached the app: gateway errors from Railway's edge
// (502/503/504) and Cloudflare's origin errors (520–530). Shared with request() in api.ts.
export function isGatewayStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || (status >= 520 && status <= 530)
}

/**
 * The fetch every server-function call goes through, so a failure looks as it does from request():
 * - no answer at all (offline, connection dropped) → "Server unreachable";
 * - 401 (no or expired login) → the browser goes to /login and the call fails with "Unauthorized";
 * - a 5xx that Start didn't produce (a gateway or proxy error page) → "Server unreachable".
 * Any other error is Start's serialized one, which the client rethrows with the server's message.
 */
export async function serverFnFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(input, init)
  } catch (error) {
    if (init?.signal?.aborted) throw error
    throw new Error('Server unreachable')
  }
  if (res.status === 401) {
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (res.status >= 500 && (isGatewayStatus(res.status) || !res.headers.has('x-tss-serialized'))) {
    throw new Error('Server unreachable')
  }
  return res
}
