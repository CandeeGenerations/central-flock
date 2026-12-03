import {createServerFn} from '@tanstack/react-start'

import {type Search, idAndBody, idInput, idsInput, inputObject, searchInput} from './validate'

// Global variables' server functions (docs/conventions/server-functions.md), the same as
// /api/global-variables, which the legacy build still calls. Login and errors come from the global
// middleware in src/start.ts.

type VariableInput = {name?: string; value?: string}

export const getGlobalVariablesFn = createServerFn({method: 'GET'})
  .validator((data: Search) => searchInput(data))
  .handler(async ({data}) => {
    const {listGlobalVariables} = await import('../../../server/services/global-variables')
    return listGlobalVariables(data.search)
  })

export const getGlobalVariableFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {getGlobalVariable} = await import('../../../server/services/global-variables')
    return getGlobalVariable(data.id)
  })

export const createGlobalVariableFn = createServerFn({method: 'POST'})
  .validator((data: VariableInput) => inputObject(data) as VariableInput)
  .handler(async ({data}) => {
    const {createGlobalVariable} = await import('../../../server/services/global-variables')
    return createGlobalVariable(data)
  })

export const updateGlobalVariableFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: VariableInput}) => idAndBody<VariableInput>(data))
  .handler(async ({data}) => {
    const {updateGlobalVariable} = await import('../../../server/services/global-variables')
    return updateGlobalVariable(data.id, data.body)
  })

export const deleteGlobalVariablesFn = createServerFn({method: 'POST'})
  .validator((data: {ids: number[]}) => idsInput(data))
  .handler(async ({data}) => {
    const {deleteGlobalVariables} = await import('../../../server/services/global-variables')
    return deleteGlobalVariables(data.ids)
  })
