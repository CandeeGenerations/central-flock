import {createServerFn} from '@tanstack/react-start'

import type {DraftInput} from '../../../server/services/drafts'
import {type Search, idAndBody, idInput, idsInput, inputObject, searchInput} from './validate'

// Drafts' server functions (docs/conventions/server-functions.md), the same as /api/drafts, which the
// legacy build still calls. Login and errors come from the global middleware in src/start.ts.

export const getDraftsFn = createServerFn({method: 'GET'})
  .validator((data: Search) => searchInput(data))
  .handler(async ({data}) => {
    const {listDrafts} = await import('../../../server/services/drafts')
    return listDrafts(data.search)
  })

export const getDraftFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {getDraft} = await import('../../../server/services/drafts')
    return getDraft(data.id)
  })

export const createDraftFn = createServerFn({method: 'POST'})
  .validator((data: DraftInput) => inputObject(data) as DraftInput)
  .handler(async ({data}) => {
    const {createDraft} = await import('../../../server/services/drafts')
    return createDraft(data)
  })

export const updateDraftFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: DraftInput}) => idAndBody<DraftInput>(data))
  .handler(async ({data}) => {
    const {updateDraft} = await import('../../../server/services/drafts')
    return updateDraft(data.id, data.body)
  })

export const duplicateDraftFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {duplicateDraft} = await import('../../../server/services/drafts')
    return duplicateDraft(data.id)
  })

export const deleteDraftsFn = createServerFn({method: 'POST'})
  .validator((data: {ids: number[]}) => idsInput(data))
  .handler(async ({data}) => {
    const {deleteDrafts} = await import('../../../server/services/drafts')
    return deleteDrafts(data.ids)
  })
