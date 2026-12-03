import {createServerFn} from '@tanstack/react-start'

// Workers' Notes' server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/schedules/workers-notes, which the legacy build still calls. Server code is imported inside
// each validator and handler, which the client build drops. Themes and stories are keyed by year and
// story number, read as `Number(req.params.…)` as the routes read them.

const service = () => import('../../../server/services/workers-notes')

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

async function year(data: unknown) {
  return {year: Number((await fields(data)).year)}
}

async function storyNumber(data: unknown) {
  return {number: Number((await fields(data)).number)}
}

// --- Editions -----------------------------------------------------------------------------------

export const getWorkersNotesEditionsFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).listWorkersNotesEditions(),
)

export const getWorkersNotesEditionFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).getWorkersNotesEdition(data.id))

export const createWorkersNotesEditionFn = createServerFn({method: 'POST'})
  .validator((data: {year: number; term: number; startingLessonNumber?: number}) => fields(data))
  .handler(async ({data}) => (await service()).createWorkersNotesEdition(data))

export const updateWorkersNotesEditionFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {status?: 'draft' | 'final'; startingLessonNumber?: number}}) =>
    idWithBody(data),
  )
  .handler(async ({data}) => (await service()).updateWorkersNotesEdition(data.id, data.body))

export const deleteWorkersNotesEditionFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).deleteWorkersNotesEdition(data.id))

export const saveWorkersNotesBlocksFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {blocks: object[]}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).saveWorkersNotesBlocks(data.id, data.body))

export const saveWorkersNotesMonthsFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {months: object[]}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).saveWorkersNotesMonths(data.id, data.body))

export const saveWorkersNotesLessonsFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {rows: object[]}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).saveWorkersNotesLessons(data.id, data.body))

// --- Hymn picker --------------------------------------------------------------------------------

export const searchWorkersNotesHymnsFn = createServerFn({method: 'GET'})
  .validator(async (data: {q?: string}) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => (await service()).searchWorkersNotesHymns(data))

// --- Yearly Themes ------------------------------------------------------------------------------

export const getYearlyThemesFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).listYearlyThemes(),
)

export const getYearlyThemeFn = createServerFn({method: 'GET'})
  .validator((data: {year: number}) => year(data))
  .handler(async ({data}) => (await service()).getYearlyTheme(data.year))

export const saveYearlyThemeFn = createServerFn({method: 'POST'})
  .validator(async (data: {year: number; body: object}) => {
    const f = await fields(data)
    return {year: Number(f.year), body: await fields(f.body)}
  })
  .handler(async ({data}) => (await service()).saveYearlyTheme(data.year, data.body))

export const deleteYearlyThemeFn = createServerFn({method: 'POST'})
  .validator((data: {year: number}) => year(data))
  .handler(async ({data}) => (await service()).deleteYearlyTheme(data.year))

// --- Betty Lukens catalogue ---------------------------------------------------------------------

export const getBettyLukensStoriesFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).listBettyLukensStories(),
)

export const saveBettyLukensStoryFn = createServerFn({method: 'POST'})
  .validator(async (data: {number: number; body: object}) => {
    const f = await fields(data)
    return {number: Number(f.number), body: await fields(f.body)}
  })
  .handler(async ({data}) => (await service()).saveBettyLukensStory(data.number, data.body))

export const deleteBettyLukensStoryFn = createServerFn({method: 'POST'})
  .validator((data: {number: number}) => storyNumber(data))
  .handler(async ({data}) => (await service()).deleteBettyLukensStory(data.number))
