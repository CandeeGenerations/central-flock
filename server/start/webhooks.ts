import * as Sentry from '@sentry/node'

import {parseErrorMessage} from '../lib/error-message.js'
import {SandboxBlockedError} from '../lib/sandbox.js'
import {checkInternalSecret, hitWebhooksRateLimit} from '../webhooks/guard.js'
import type {WebhookResult} from '../webhooks/result.js'

// The Start side of /webhooks/* (src/routes/webhooks/): turns the shared, transport-free handlers in
// server/webhooks/ into Fetch API Responses that match what the Express app sent, byte for byte where
// a caller could tell: status, JSON body and key order, Content-Type, the secret check and the rate
// limit headers. What isn't matched is listed in docs/conventions/server-functions.md.
//
// Loaded with a dynamic import from the route files, so nothing here (or the database behind the
// handlers) loads while the build prerenders the shell.

const JSON_TYPE = 'application/json; charset=utf-8'
const BODY_LIMIT = 20 * 1024 * 1024 // express.json({limit: '20mb'}) in server/app.ts

export function jsonResponse(result: Pick<WebhookResult, 'status' | 'body'>): Response {
  return new Response(JSON.stringify(result.body), {status: result.status, headers: {'Content-Type': JSON_TYPE}})
}

/** Express's final error handler: a 500 that says nothing about the cause. */
function internalError(error: unknown): Response {
  console.error('Unhandled error:', error)
  return jsonResponse({status: 500, body: {error: 'Internal server error'}})
}

export type GuardOutcome = {refusal: Response} | {body: unknown; headers: Array<[string, string]>}

/**
 * Everything Express ran before a webhook handler, in its order: express.json(), the rate limit,
 * then the X-Internal-Secret check. Returns the response to refuse with, or the parsed body and the
 * rate-limit headers to add to the handler's response.
 */
export async function guardWebhookRequest(request: Request): Promise<GuardOutcome> {
  let body: unknown
  try {
    body = await readJsonBody(request)
  } catch (error) {
    // A body express.json() rejects (bad JSON, a bare string or number, over 20 MB) carries a 4xx
    // status, which Sentry's Express handler skips and the final handler turns into this 500.
    return {refusal: internalError(error)}
  }

  const {refusal, headers} = await hitWebhooksRateLimit()
  if (refusal) return {refusal: withHeaders(jsonResponse(refusal), headers)}

  const denied = checkInternalSecret(request.headers.get('X-Internal-Secret') ?? undefined)
  if (denied) return {refusal: withHeaders(jsonResponse(denied), headers)}

  return {body, headers}
}

export function withHeaders(response: Response, headers: Array<[string, string]>): Response {
  for (const [name, value] of headers) response.headers.append(name, value)
  return response
}

/**
 * Runs a shared handler and answers as the Express route did. `errors` picks which Express error path
 * the route had: 'async' for routes wrapped in asyncHandler (409 for a sandbox refusal, otherwise
 * Sentry and a 500 with the error's message), 'express' for a plain route (Express's error handlers:
 * 409 for a sandbox refusal, otherwise Sentry and a bare 500).
 */
export async function runWebhook(
  handler: () => WebhookResult | Promise<WebhookResult>,
  errors: 'async' | 'express' = 'async',
): Promise<Response> {
  let result: WebhookResult
  try {
    result = await handler()
  } catch (error) {
    if (error instanceof SandboxBlockedError) return jsonResponse({status: 409, body: {error: error.message}})
    Sentry.captureException(error)
    if (errors === 'express') return internalError(error)
    console.error('Unhandled route error:', error)
    return jsonResponse({status: 500, body: {error: parseErrorMessage(error)}})
  }
  const response = jsonResponse(result)
  result.afterResponse?.()
  return response
}

/** No webhook at this path or method: Express's own 404 page (finalhandler), as the bridge served it. */
export function webhookNotFound(request: Request): Response {
  const {pathname} = new URL(request.url)
  const html =
    '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Error</title>\n</head>\n<body>\n' +
    `<pre>${escapeHtml(`Cannot ${request.method} ${pathname}`).replaceAll('  ', ' &nbsp;')}</pre>\n` +
    '</body>\n</html>\n'
  return new Response(request.method === 'HEAD' ? null : html, {
    status: 404,
    headers: {
      'Content-Security-Policy': "default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': 'text/html; charset=utf-8',
    },
  })
}

/**
 * express.json() as server/app.ts configures it: only `application/json` bodies are parsed; no body
 * at all leaves it undefined; an empty one is {}; strict mode takes only an object or array.
 */
async function readJsonBody(request: Request): Promise<unknown> {
  const hasBody = request.headers.has('transfer-encoding') || request.headers.has('content-length')
  if (!hasBody || !isJsonType(request.headers.get('content-type'))) return undefined
  const text = await request.text()
  if (Buffer.byteLength(text) > BODY_LIMIT) throw new Error('request entity too large')
  if (text.length === 0) return {}
  const first = /^[ \t\n\r]*([^ \t\n\r])/.exec(text)?.[1]
  if (first !== '{' && first !== '[') throw new SyntaxError(`Unexpected token in JSON body (strict mode)`)
  return JSON.parse(text)
}

function isJsonType(contentType: string | null): boolean {
  if (!contentType) return false
  return contentType.split(';')[0].trim().toLowerCase() === 'application/json'
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
