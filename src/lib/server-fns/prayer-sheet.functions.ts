import {createServerFn} from '@tanstack/react-start'

// The Prayer Sheet's server functions (docs/conventions/server-functions.md): the same data and errors
// as /api/prayer-sheet, which the legacy build still calls. Server code is imported inside each
// validator and handler, which the client build drops. No file responses: the photo import takes the
// image as base64 in the body, and the saved photo is served from /uploads.

const service = () => import('../../../server/services/prayer-sheet')

async function fields(data: unknown): Promise<Record<string, unknown>> {
  const {objectInput} = await import('../../../server/start/server-fn-input')
  return objectInput(data)
}

async function id(data: unknown) {
  const {idInput} = await import('../../../server/start/server-fn-input')
  return idInput(data)
}

async function idWithBody(data: unknown) {
  const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
  return idWithBodyInput(data)
}

// --- Editions -----------------------------------------------------------------------------------

/** GET /api/prayer-sheet/editions?page=&year=&search=. */
export const getPrayerSheetEditionsFn = createServerFn({method: 'GET'})
  .validator(async (data: {page?: string; year?: string; search?: string}) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => (await service()).listPrayerSheetEditions(data))

export const getPrayerSheetEditionYearsFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).listPrayerSheetEditionYears(),
)

export const getPrayerSheetEditionFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).getPrayerSheetEdition(data.id))

export const createPrayerSheetEditionFn = createServerFn({method: 'POST'})
  .validator((data: {newSundayDate: string}) => fields(data))
  .handler(async ({data}) => (await service()).createPrayerSheetEdition(data))

/** POST /api/prayer-sheet/editions/import-photo: Claude reads the photo (a sandbox refusal is a 409). */
export const importPrayerSheetPhotoFn = createServerFn({method: 'POST'})
  .validator((data: {imageData: string; mediaType: string}) => fields(data))
  .handler(async ({data}) => (await service()).importPrayerSheetPhoto(data))

export const updatePrayerSheetEditionFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {themeColor?: string; columnSplit?: number | null}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).updatePrayerSheetEdition(data.id, data.body))

export const deletePrayerSheetEditionFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).deletePrayerSheetEdition(data.id))

// --- Sundays and entries ------------------------------------------------------------------------

export const addPrayerSheetSundayFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {sundayDate: string}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).addPrayerSheetSunday(data.id, data.body))

export const reorderPrayerSheetSundaysFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {orderedIds: number[]}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).reorderPrayerSheetSundays(data.id, data.body))

export const deletePrayerSheetSundayFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).deletePrayerSheetSunday(data.id))

export const addPrayerSheetEntryFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {text?: string; sortOrder?: number}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).addPrayerSheetEntry(data.id, data.body))

export const reorderPrayerSheetEntriesFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {orderedIds: number[]}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).reorderPrayerSheetEntries(data.id, data.body))

export const updatePrayerSheetEntryFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {text?: string; sortOrder?: number}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).updatePrayerSheetEntry(data.id, data.body))

export const deletePrayerSheetEntryFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).deletePrayerSheetEntry(data.id))

// --- Settings and ministry items ----------------------------------------------------------------

export const getPrayerSheetSettingsFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).getPrayerSheetSettings(),
)

export const updatePrayerSheetSettingsFn = createServerFn({method: 'POST'})
  .validator((data: Record<string, string>) => fields(data))
  .handler(async ({data}) => (await service()).updatePrayerSheetSettings(data))

export const getPrayerSheetMinistryItemsFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).listPrayerSheetMinistryItems(),
)

/** PUT /api/prayer-sheet/ministry-items took the list as the whole body; here it is `{items}`. */
export const replacePrayerSheetMinistryItemsFn = createServerFn({method: 'POST'})
  .validator(async (data: {items: {text: string; bold: boolean; sortOrder: number}[]}) => {
    const f = await fields(data)
    return {items: f.items}
  })
  .handler(async ({data}) => (await service()).replacePrayerSheetMinistryItems(data.items))
