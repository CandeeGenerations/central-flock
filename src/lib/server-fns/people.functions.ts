import {createServerFn} from '@tanstack/react-start'

import type {PeopleListQuery, PersonInput} from '../../../server/services/people'

// People's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/people, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts. Server code is imported inside each validator and handler, which
// the client build drops. The CSV export is a server route (src/routes/api/people.export.ts).

/** GET /api/people/duplicates. */
export const getDuplicatePeople = createServerFn({method: 'GET'}).handler(async () => {
  const {findDuplicatePeople} = await import('../../../server/services/people')
  return findDuplicatePeople()
})

/** GET /api/people: the query as the client's query string carried it. */
export const getPeople = createServerFn({method: 'GET'})
  .validator(async (data: PeopleListQuery) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {listPeople} = await import('../../../server/services/people')
    return listPeople(data)
  })

/** GET /api/people/:id. */
export const getPerson = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getPerson} = await import('../../../server/services/people')
    return getPerson(data.id)
  })

/** POST /api/people. */
export const createPersonFn = createServerFn({method: 'POST'})
  .validator(async (data: PersonInput) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createPerson} = await import('../../../server/services/people')
    return createPerson(data)
  })

/** PUT /api/people/:id. */
export const updatePersonFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: PersonInput}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updatePerson} = await import('../../../server/services/people')
    return updatePerson(data.id, data.body)
  })

/** DELETE /api/people/:id. */
export const deletePersonFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deletePerson} = await import('../../../server/services/people')
    return deletePerson(data.id)
  })

/** PATCH /api/people/:id/status. */
export const togglePersonStatusFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {togglePersonStatus} = await import('../../../server/services/people')
    return togglePersonStatus(data.id)
  })
