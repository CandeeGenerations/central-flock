import {createServerFn} from '@tanstack/react-start'

// Fill America's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/fill-america under Express. The login check and error handling come from the global middleware
// in src/start.ts. Server code is imported inside each validator and handler, which the client build
// drops. The results text is sent through Messages (sendMessage), not here.

type Query = Record<string, string>
type Body = Record<string, unknown>

/** A campaign's `:id` and a second path parameter, read as Express read them (`Number(...)`). */
async function campaignPathInput<K extends string>(data: unknown, key: K) {
  const {objectInput} = await import('../../../server/start/server-fn-input')
  const fields = objectInput(data)
  return {id: Number(fields.id), [key]: Number(fields[key])} as {id: number} & Record<K, number>
}

/** As campaignPathInput, plus the JSON body. */
async function campaignPathBodyInput<K extends string>(data: unknown, key: K) {
  const {objectInput} = await import('../../../server/start/server-fn-input')
  const fields = objectInput(data)
  return {...(await campaignPathInput(data, key)), body: objectInput(fields.body)}
}

// --- Households ---

/** GET /api/fill-america/households */
export const getHouseholdsFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {listHouseholds} = await import('../../../server/services/fill-america')
    return listHouseholds(data)
  })

/** POST /api/fill-america/households */
export const createHouseholdFn = createServerFn({method: 'POST'})
  .validator(async (data: {name: string}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createHousehold} = await import('../../../server/services/fill-america')
    return createHousehold(data)
  })

/** PATCH /api/fill-america/households/:id */
export const updateHouseholdFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateHousehold} = await import('../../../server/services/fill-america')
    return updateHousehold(data.id, data.body)
  })

/** DELETE /api/fill-america/households/:id */
export const deleteHouseholdFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteHousehold} = await import('../../../server/services/fill-america')
    return deleteHousehold(data.id)
  })

/** PUT /api/fill-america/households/:id/contacts */
export const setHouseholdContactsFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {setHouseholdContacts} = await import('../../../server/services/fill-america')
    return setHouseholdContacts(data.id, data.body)
  })

/** POST /api/fill-america/households/reorder */
export const reorderHouseholdsFn = createServerFn({method: 'POST'})
  .validator(async (data: {ids: number[]}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {reorderHouseholds} = await import('../../../server/services/fill-america')
    return reorderHouseholds(data)
  })

// --- Campaigns ---

/** GET /api/fill-america/campaigns */
export const getCampaignsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listCampaigns} = await import('../../../server/services/fill-america')
  return listCampaigns()
})

/** GET /api/fill-america/campaigns/:id (the id may be the URL's string, as Express read it). */
export const getCampaignFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number | string}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getCampaign} = await import('../../../server/services/fill-america')
    return getCampaign(data.id)
  })

/** POST /api/fill-america/campaigns */
export const createCampaignFn = createServerFn({method: 'POST'})
  .validator(async (data: Body) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createCampaign} = await import('../../../server/services/fill-america')
    return createCampaign(data)
  })

/** PATCH /api/fill-america/campaigns/:id */
export const updateCampaignFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateCampaign} = await import('../../../server/services/fill-america')
    return updateCampaign(data.id, data.body)
  })

/** DELETE /api/fill-america/campaigns/:id */
export const deleteCampaignFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteCampaign} = await import('../../../server/services/fill-america')
    return deleteCampaign(data.id)
  })

// --- Grid writes ---

/** PUT /api/fill-america/campaigns/:id/weeks/:weekNo */
export const saveDoorHangersFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; weekNo: number; body: Body}) => campaignPathBodyInput(data, 'weekNo'))
  .handler(async ({data}) => {
    const {saveDoorHangers} = await import('../../../server/services/fill-america')
    return saveDoorHangers(data.id, data.weekNo, data.body)
  })

/** PUT /api/fill-america/campaigns/:id/roster/:householdId */
export const saveRosterEntryFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; householdId: number; body: Body}) => campaignPathBodyInput(data, 'householdId'))
  .handler(async ({data}) => {
    const {saveRosterEntry} = await import('../../../server/services/fill-america')
    return saveRosterEntry(data.id, data.householdId, data.body).row
  })

/** PUT /api/fill-america/campaigns/:id/roster/:householdId/household */
export const changeRosterHouseholdFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; householdId: number; body: Body}) => campaignPathBodyInput(data, 'householdId'))
  .handler(async ({data}) => {
    const {changeRosterHousehold} = await import('../../../server/services/fill-america')
    return changeRosterHousehold(data.id, data.householdId, data.body)
  })

/** DELETE /api/fill-america/campaigns/:id/roster/:householdId */
export const removeRosterEntryFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; householdId: number}) => campaignPathInput(data, 'householdId'))
  .handler(async ({data}) => {
    const {removeRosterEntry} = await import('../../../server/services/fill-america')
    return removeRosterEntry(data.id, data.householdId)
  })

/** PUT /api/fill-america/campaigns/:id/tracts */
export const saveTractsFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {saveTracts} = await import('../../../server/services/fill-america')
    return saveTracts(data.id, data.body)
  })

// --- Non-reporter texts ---

/** GET /api/fill-america/campaigns/:id/weeks/:weekNo/non-reporters */
export const getNonReportersFn = createServerFn({method: 'GET'})
  .validator((data: {id: number; weekNo: number}) => campaignPathInput(data, 'weekNo'))
  .handler(async ({data}) => {
    const {listNonReporters} = await import('../../../server/services/fill-america-non-reporters')
    return listNonReporters(data.id, data.weekNo)
  })

/** POST /api/fill-america/campaigns/:id/reminders: text (or schedule) a week's non-reporters. */
export const sendNonReporterReminderFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {sendNonReporterReminder} = await import('../../../server/services/fill-america-reminders')
    return sendNonReporterReminder(data.id, data.body)
  })

// --- Dashboard ---

/** GET /api/fill-america/series */
export const getFaSeriesFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {fillAmericaSeries} = await import('../../../server/services/fill-america')
    return fillAmericaSeries(data)
  })

/** GET /api/fill-america/summary */
export const getFaSummaryFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {fillAmericaSummary} = await import('../../../server/services/fill-america')
    return fillAmericaSummary(data)
  })

/** GET /api/fill-america/leaderboard (both boards; `scope` picks one) */
export const getLeaderboardFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {leaderboard} = await import('../../../server/services/fill-america')
    return leaderboard(data)
  })
