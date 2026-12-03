import {createServerFn} from '@tanstack/react-start'

import {inputObject, stringField} from './validate'

// Connections' server functions (docs/conventions/server-functions.md), the same as the authenticated
// /api/connections endpoints, which the legacy build still calls. The OAuth callback Canva and
// Metricool redirect the browser to stays on Express for now (connectionsCallbackRouter).

export const getConnectionsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listConnections} = await import('../../../server/services/connections')
  return listConnections()
})

export const startConnectionFn = createServerFn({method: 'POST'})
  .validator((data: {provider: string; target: 'local' | 'public'}) => ({
    ...stringField(data, 'provider'),
    target: inputObject(data).target,
  }))
  .handler(async ({data}) => {
    const {startConnection} = await import('../../../server/services/connections')
    return startConnection(data.provider, data.target)
  })

export const checkConnectionFn = createServerFn({method: 'POST'})
  .validator((data: {provider: string}) => stringField(data, 'provider'))
  .handler(async ({data}) => {
    const {checkConnection} = await import('../../../server/services/connections')
    return checkConnection(data.provider)
  })

export const disconnectConnectionFn = createServerFn({method: 'POST'})
  .validator((data: {provider: string}) => stringField(data, 'provider'))
  .handler(async ({data}) => {
    const {disconnectConnection} = await import('../../../server/services/connections')
    return disconnectConnection(data.provider)
  })
