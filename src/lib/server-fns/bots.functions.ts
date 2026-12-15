import {createServerFn} from '@tanstack/react-start'

import {inputObject, pageInput, stringField} from './validate'

// Bots' server functions (docs/conventions/server-functions.md): the consent page a Bot sends you to
// when it signs in (src/routes/oauth.authorize.tsx), and Settings → the Shepherd's Assistant. Both
// need the normal login, from the global middleware. The OAuth endpoints the Bot itself calls are
// server routes (server/start/oauth.ts).

type AuthorizeParams = import('../../../server/services/bots').AuthorizeParams

const AUTHORIZE_KEYS = [
  'response_type',
  'client_id',
  'redirect_uri',
  'code_challenge',
  'code_challenge_method',
  'scope',
  'state',
] as const

function authorizeParams(data: unknown): AuthorizeParams {
  const input = inputObject(data)
  const params: Record<string, string> = {}
  for (const key of AUTHORIZE_KEYS) {
    const value = input[key]
    if (value === undefined) continue
    if (typeof value !== 'string') throw new Error(`Invalid input: ${key}`)
    params[key] = value
  }
  return params
}

export const getConsentRequestFn = createServerFn({method: 'GET'})
  .validator(authorizeParams)
  .handler(async ({data}) => {
    const {consentRequest} = await import('../../../server/services/bots')
    return consentRequest(data)
  })

export const decideConsentFn = createServerFn({method: 'POST'})
  .validator((data: {params: AuthorizeParams; approved: string[] | null}) => {
    const {params, approved} = inputObject(data)
    if (approved !== null && (!Array.isArray(approved) || !approved.every((a) => typeof a === 'string'))) {
      throw new Error('Invalid input: approved')
    }
    return {params: authorizeParams(params), approved: approved as string[] | null}
  })
  .handler(async ({data}) => {
    const {decideConsent} = await import('../../../server/services/bots')
    return {redirectTo: decideConsent(data.params, data.approved)}
  })

export const getBotsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listBots} = await import('../../../server/services/bots')
  return listBots()
})

export const switchOffBotFn = createServerFn({method: 'POST'})
  .validator((data: {id: string}) => stringField(data, 'id'))
  .handler(async ({data}) => {
    const {switchOffBot} = await import('../../../server/services/bots')
    switchOffBot(data.id)
    return {ok: true}
  })

/** Removes a switched-off Bot and its activity list. */
export const removeBotFn = createServerFn({method: 'POST'})
  .validator((data: {id: string}) => stringField(data, 'id'))
  .handler(async ({data}) => {
    const {removeBot} = await import('../../../server/services/bots')
    removeBot(data.id)
    return {ok: true}
  })

/** One page of a Bot's activity list, newest first (plans/central-flock-mcp.md decision 29). */
export const getBotActivityFn = createServerFn({method: 'GET'})
  .validator((data: {botId: string; cursor?: number}) => ({...stringField(data, 'botId'), ...pageInput(data)}))
  .handler(async ({data}) => {
    const {listBotActivity} = await import('../../../server/services/bot-activity')
    return listBotActivity(data.botId, data)
  })
