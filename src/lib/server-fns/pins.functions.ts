import {createServerFn} from '@tanstack/react-start'

import {idInput, idsInput, inputObject} from './validate'

// Pins' server functions (docs/conventions/server-functions.md; CONTEXT.md → Pin). Login and errors come
// from the global middleware in src/start.ts; the service checks the path and label.

export const getPinsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listPins} = await import('../../../server/services/pins')
  return listPins()
})

export const addPinFn = createServerFn({method: 'POST'})
  .validator((data: {path: string; label: string}) => {
    const {path, label} = inputObject(data)
    return {path, label}
  })
  .handler(async ({data}) => {
    const {addPin} = await import('../../../server/services/pins')
    return addPin(data)
  })

export const renamePinFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; label: string}) => ({...idInput(data), label: inputObject(data).label}))
  .handler(async ({data}) => {
    const {renamePin} = await import('../../../server/services/pins')
    return renamePin(data.id, data.label)
  })

export const removePinFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {removePin} = await import('../../../server/services/pins')
    removePin(data.id)
    return {success: true as const}
  })

export const reorderPinsFn = createServerFn({method: 'POST'})
  .validator((data: {ids: number[]}) => ({ids: idsInput(data).ids ?? []}))
  .handler(async ({data}) => {
    const {reorderPins} = await import('../../../server/services/pins')
    return reorderPins(data.ids)
  })
