import {createServerFn} from '@tanstack/react-start'

import {inputObject} from './validate'

// Settings → Sign-in's server functions (docs/conventions/server-functions.md; ADR 0046). Managing
// Passkeys needs a session, which the global middleware in src/start.ts checks. Signing in itself is
// public, so it is the /api/auth/* server routes instead.

export const getSignInOverviewFn = createServerFn({method: 'GET'}).handler(async () => {
  const {signInOverview} = await import('../../../server/start/sign-in')
  return signInOverview()
})

export const startPasskeyRegistrationFn = createServerFn({method: 'POST'}).handler(async () => {
  const {startPasskeyRegistration} = await import('../../../server/start/sign-in')
  return startPasskeyRegistration()
})

export const finishPasskeyRegistrationFn = createServerFn({method: 'POST'})
  // The browser's response as JSON text, like the options (src/lib/sign-in-api.ts).
  .validator((data: {response: string; challengeToken: string}) => {
    const {response, challengeToken} = inputObject(data)
    if (typeof response !== 'string') throw new Error('Invalid input: response')
    if (typeof challengeToken !== 'string') throw new Error('Invalid input: challengeToken')
    return {response, challengeToken}
  })
  .handler(async ({data}) => {
    const {finishPasskeyRegistration} = await import('../../../server/start/sign-in')
    return finishPasskeyRegistration(data)
  })

export const renamePasskeyFn = createServerFn({method: 'POST'})
  .validator((data: {id: string; name: string}) => {
    const {id, name} = inputObject(data)
    if (typeof id !== 'string') throw new Error('Invalid input: id')
    if (typeof name !== 'string') throw new Error('Invalid input: name')
    return {id, name}
  })
  .handler(async ({data}) => {
    const {renameOwnPasskey} = await import('../../../server/start/sign-in')
    return renameOwnPasskey(data)
  })

export const removePasskeyFn = createServerFn({method: 'POST'})
  .validator((data: {id: string}) => {
    const {id} = inputObject(data)
    if (typeof id !== 'string') throw new Error('Invalid input: id')
    return {id}
  })
  .handler(async ({data}) => {
    const {removeOwnPasskey} = await import('../../../server/start/sign-in')
    return removeOwnPasskey(data)
  })

export const signOutEverywhereFn = createServerFn({method: 'POST'}).handler(async () => {
  const {signOutEverywhere} = await import('../../../server/start/sign-in')
  return signOutEverywhere()
})
