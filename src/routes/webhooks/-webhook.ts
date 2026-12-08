import type {WebhookResult} from '../../../server/webhooks/result'

// Shared by the /webhooks/* server routes (the leading `-` keeps this file out of the route tree).
// Server code is imported inside the handlers, never at the top: route files load while the build
// prerenders the shell, and the handlers' modules open the database.

const loadStartWebhooks = () => import('../../../server/start/webhooks')

interface HandlerCtx {
  request: Request
  params: Record<string, string>
  context: unknown
}

/**
 * A server-route handler for one webhook: loads the shared handler module, runs it with the request's
 * params and parsed body, and answers as the Express route did (server/start/webhooks.ts).
 */
export function webhookHandler<M>(
  load: () => Promise<M>,
  run: (
    mod: M,
    input: {params: Record<string, string>; body: unknown; request: Request},
  ) => WebhookResult | Promise<WebhookResult>,
  errors: 'async' | 'express' = 'async',
) {
  return async ({request, params, context}: HandlerCtx): Promise<Response> => {
    const [{runWebhook}, mod] = await Promise.all([loadStartWebhooks(), load()])
    const body = (context as {webhookBody?: unknown} | undefined)?.webhookBody
    return runWebhook(() => run(mod, {params, body, request}), errors)
  }
}

/** The query value when the key appears exactly once, as Express's simple query parser gives a string. */
export function singleQueryValue(request: Request, key: string): string | undefined {
  const values = new URL(request.url).searchParams.getAll(key)
  return values.length === 1 ? values[0] : undefined
}

/** Any other method on a webhook path: Express's 404, after the guard (as Express ran it). */
export async function webhookNotFound({request}: {request: Request}): Promise<Response> {
  return (await loadStartWebhooks()).webhookNotFound(request)
}
