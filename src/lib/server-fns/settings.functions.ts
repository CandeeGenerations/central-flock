import {createServerFn} from '@tanstack/react-start'

import {inputObject} from './validate'

// Settings' server functions (docs/conventions/server-functions.md), the same as /api/settings, which
// the legacy build still calls. Login and errors come from the global middleware in src/start.ts.

export const getSettingsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listSettings} = await import('../../../server/services/settings')
  return listSettings()
})

export const updateSettingFn = createServerFn({method: 'POST'})
  .validator((data: {key: string; value: string}) => {
    const {key, value} = inputObject(data)
    if (typeof key !== 'string') throw new Error('Invalid input: key')
    // The service answers a missing or non-string value with "value is required", as the route did.
    return {key, value}
  })
  .handler(async ({data}) => {
    const {updateSetting} = await import('../../../server/services/settings')
    return updateSetting(data.key, data.value)
  })

export const testWebhookFn = createServerFn({method: 'POST'}).handler(async () => {
  const {testWebhook} = await import('../../../server/services/settings')
  return testWebhook()
})
