import {createServerFn} from '@tanstack/react-start'

import type {GroupInput, NonMembersQuery} from '../../../server/services/groups'

// Groups' server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/groups, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts. Server code is imported inside each validator and handler, which
// the client build drops. The CSV export is a server route (src/routes/api/groups.$id.export.ts).

/** GET /api/groups. */
export const getGroups = createServerFn({method: 'GET'}).handler(async () => {
  const {listGroups} = await import('../../../server/services/groups')
  return listGroups()
})

/** GET /api/groups/:id. */
export const getGroup = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getGroup} = await import('../../../server/services/groups')
    return getGroup(data.id)
  })

/** POST /api/groups. */
export const createGroupFn = createServerFn({method: 'POST'})
  .validator(async (data: GroupInput) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as GroupInput
  })
  .handler(async ({data}) => {
    const {createGroup} = await import('../../../server/services/groups')
    return createGroup(data)
  })

/** PUT /api/groups/:id. */
export const updateGroupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: GroupInput}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data) as {id: number; body: GroupInput}
  })
  .handler(async ({data}) => {
    const {updateGroup} = await import('../../../server/services/groups')
    return updateGroup(data.id, data.body)
  })

/** DELETE /api/groups/:id. */
export const deleteGroupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteGroup} = await import('../../../server/services/groups')
    return deleteGroup(data.id)
  })

/** POST /api/groups/:id/duplicate. */
export const duplicateGroupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {duplicateGroup} = await import('../../../server/services/groups')
    return duplicateGroup(data.id)
  })

/** POST /api/groups/:id/members: `personIds` reaches the service unchecked, as Express passed it on. */
export const addGroupMembersFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; personIds: number[]}) => {
    const {idInput, objectInput} = await import('../../../server/start/server-fn-input')
    return {...idInput(data), personIds: objectInput(data).personIds as number[]}
  })
  .handler(async ({data}) => {
    const {addGroupMembers} = await import('../../../server/services/groups')
    return addGroupMembers(data.id, data.personIds)
  })

/** DELETE /api/groups/:id/members: `personIds` reaches the service unchecked, as Express passed it on. */
export const removeGroupMembersFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; personIds: number[]}) => {
    const {idInput, objectInput} = await import('../../../server/start/server-fn-input')
    return {...idInput(data), personIds: objectInput(data).personIds as number[]}
  })
  .handler(async ({data}) => {
    const {removeGroupMembers} = await import('../../../server/services/groups')
    return removeGroupMembers(data.id, data.personIds)
  })

/** GET /api/groups/:id/non-members: the query as the client's query string carried it. */
export const getNonMembers = createServerFn({method: 'GET'})
  .validator(async (data: {id: number; query: NonMembersQuery}) => {
    const {idWithQueryInput} = await import('../../../server/start/server-fn-input')
    return idWithQueryInput(data)
  })
  .handler(async ({data}) => {
    const {listNonMembers} = await import('../../../server/services/groups')
    return listNonMembers(data.id, data.query)
  })
