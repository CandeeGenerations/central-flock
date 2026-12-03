import {createServerFn} from '@tanstack/react-start'

import type {TemplateInput} from '../../../server/services/templates'
import {type Search, idAndBody, idInput, idsInput, inputObject, searchInput} from './validate'

// Templates' server functions (docs/conventions/server-functions.md), the same as /api/templates, which
// the legacy build still calls. Login and errors come from the global middleware in src/start.ts.

export const getTemplatesFn = createServerFn({method: 'GET'})
  .validator((data: Search) => searchInput(data))
  .handler(async ({data}) => {
    const {listTemplates} = await import('../../../server/services/templates')
    return listTemplates(data.search)
  })

export const getTemplateFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {getTemplate} = await import('../../../server/services/templates')
    return getTemplate(data.id)
  })

export const createTemplateFn = createServerFn({method: 'POST'})
  .validator((data: TemplateInput) => inputObject(data) as TemplateInput)
  .handler(async ({data}) => {
    const {createTemplate} = await import('../../../server/services/templates')
    return createTemplate(data)
  })

export const updateTemplateFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: TemplateInput}) => idAndBody<TemplateInput>(data))
  .handler(async ({data}) => {
    const {updateTemplate} = await import('../../../server/services/templates')
    return updateTemplate(data.id, data.body)
  })

export const duplicateTemplateFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {duplicateTemplate} = await import('../../../server/services/templates')
    return duplicateTemplate(data.id)
  })

export const deleteTemplatesFn = createServerFn({method: 'POST'})
  .validator((data: {ids: number[]}) => idsInput(data))
  .handler(async ({data}) => {
    const {deleteTemplates} = await import('../../../server/services/templates')
    return deleteTemplates(data.ids)
  })
