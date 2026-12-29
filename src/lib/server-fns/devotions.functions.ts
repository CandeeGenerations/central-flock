import {createServerFn} from '@tanstack/react-start'

import {pageInput} from './validate'

// Devotions' server functions (docs/conventions/server-functions.md), one per /api/devotions call the
// app makes. The login check and error handling come from the global middleware in src/start.ts; a
// service's HttpError keeps its status and message. Server code is imported inside each handler: the
// database opens on import, and this module also loads while the build prerenders the shell.
//
// The validators check the shape the Express routes relied on (an object body, numeric ids) and
// leave the field checks, with their messages, to the services in server/services/devotion-*.ts.
//
// POST /api/devotions/timestamps is a server route instead (src/routes/api/devotions.timestamps.ts),
// since the devotion script on the Mac calls it by URL. POST /api/devotions/scan-drafts/cleanup wasn't
// carried over: start-up runs the cleanup itself.

type Fields = Record<string, unknown>

/** An object body or query, as Express parsed it; nothing (undefined) reads as empty. */
function fields(data: unknown): Fields {
  if (data == null) return {}
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected an object')
  return data as Fields
}

/** An id, read as the Express routes read `req.params.id`: Number(...). */
function idField(data: unknown): {id: number} {
  return {id: Number(fields(data).id)}
}

/** `{id, data}`: an id plus an object body, for the PUT routes. */
function idAndBody(data: unknown): {id: number; data: Fields} {
  const input = fields(data)
  return {id: Number(input.id), data: fields(input.data)}
}

// --- Reads --------------------------------------------------------------------------------------

/** GET /api/devotions: the list's query, as the query string carried it (see queryParams in devotion-api.ts). */
export const getDevotionsPage = createServerFn({method: 'GET'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {listDevotions} = await import('../../../server/services/devotion-records')
    return listDevotions(data)
  })

export const getDevotionById = createServerFn({method: 'GET'})
  .validator(idField)
  .handler(async ({data}) => {
    const {getDevotion} = await import('../../../server/services/devotion-records')
    return getDevotion(data.id)
  })

export const getDevotionStatsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getDevotionStats} = await import('../../../server/services/devotion-stats')
  return getDevotionStats()
})

export const getScriptureStatsFn = createServerFn({method: 'GET'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {getScriptureStats} = await import('../../../server/services/devotion-stats')
    return getScriptureStats(data)
  })

export const getSpeakerStatsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getSpeakerStats} = await import('../../../server/services/devotion-stats')
  return getSpeakerStats()
})

export const getNextDevotionNumberFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getNextDevotionNumber} = await import('../../../server/services/devotion-records')
  return getNextDevotionNumber()
})

export const getDevotionMonthsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getDevotionMonths} = await import('../../../server/services/devotion-records')
  return getDevotionMonths()
})

export const getScriptureLookupFn = createServerFn({method: 'GET'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {lookupScripture} = await import('../../../server/services/devotion-stats')
    return lookupScripture(data)
  })

export const getDuplicateScripturesFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getDuplicateScriptures} = await import('../../../server/services/devotion-stats')
  return getDuplicateScriptures()
})

/** `numbers` is the comma-separated list GET /by-numbers took. */
export const getDevotionsByNumbersFn = createServerFn({method: 'GET'})
  .validator((data: unknown) => ({numbers: fields(data).numbers}))
  .handler(async ({data}) => {
    const {getDevotionsByNumbers} = await import('../../../server/services/devotion-records')
    return getDevotionsByNumbers(data.numbers)
  })

export const getChainAuditFn = createServerFn({method: 'GET'})
  .validator(idField)
  .handler(async ({data}) => {
    const {getChainAudit} = await import('../../../server/services/devotion-chain')
    return getChainAudit(data.id)
  })

export const getDevotionAuditFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getDevotionAudit} = await import('../../../server/services/devotion-chain')
  return getDevotionAudit()
})

export const getSwapCheckFn = createServerFn({method: 'GET'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: Number(input.id), targetId: Number(input.targetId)}
  })
  .handler(async ({data}) => {
    const {checkDevotionSwap} = await import('../../../server/services/devotion-records')
    return checkDevotionSwap(data.id, data.targetId)
  })

export const getTylerPreviousFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getTylerPrevious} = await import('../../../server/services/devotion-records')
  return getTylerPrevious()
})

// --- Devotion writes ----------------------------------------------------------------------------

export const createDevotionFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {createDevotion} = await import('../../../server/services/devotion-records')
    return createDevotion(data)
  })

export const updateDevotionFn = createServerFn({method: 'POST'})
  .validator(idAndBody)
  .handler(async ({data}) => {
    const {updateDevotion} = await import('../../../server/services/devotion-records')
    return updateDevotion(data.id, data.data)
  })

export const deleteDevotionFn = createServerFn({method: 'POST'})
  .validator(idField)
  .handler(async ({data}) => {
    const {deleteDevotion} = await import('../../../server/services/devotion-records')
    return deleteDevotion(data.id)
  })

export const toggleDevotionFieldFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: Number(input.id), field: String(input.field)}
  })
  .handler(async ({data}) => {
    const {toggleDevotionField} = await import('../../../server/services/devotion-records')
    return toggleDevotionField(data.id, data.field)
  })

export const swapDevotionsFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: Number(input.id), targetId: Number(input.targetId)}
  })
  .handler(async ({data}) => {
    const {swapDevotions} = await import('../../../server/services/devotion-records')
    return swapDevotions(data.id, data.targetId)
  })

/** YouTube transcript (a public read) and a Claude call; refuses in a sandbox. */
export const analyzeBibleVersesFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({url: fields(data).url}))
  .handler(async ({data}) => {
    const {analyzeBibleVerses} = await import('../../../server/services/devotion-records')
    return analyzeBibleVerses(data.url)
  })

export const importDevotionsXlsxFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {importDevotionsWorkbook} = await import('../../../server/services/devotion-records')
    return importDevotionsWorkbook(data)
  })

export const importPublishingGuideFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({entries: fields(data).entries}))
  .handler(async ({data}) => {
    const {importPublishingGuide} = await import('../../../server/services/devotion-records')
    return importPublishingGuide(data.entries)
  })

// --- Chains -------------------------------------------------------------------------------------

export const fixChainRootFn = createServerFn({method: 'POST'})
  .validator(idField)
  .handler(async ({data}) => {
    const {fixChainRoot} = await import('../../../server/services/devotion-chain')
    return fixChainRoot(data.id)
  })

export const insertIntoChainFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: Number(input.id), numbers: input.numbers, number: input.number}
  })
  .handler(async ({data}) => {
    const {insertIntoChain} = await import('../../../server/services/devotion-chain')
    return insertIntoChain(data.id, {numbers: data.numbers, number: data.number})
  })

export const updateChainIgnoresFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: Number(input.id), add: input.add, remove: input.remove}
  })
  .handler(async ({data}) => {
    const {updateChainIgnores} = await import('../../../server/services/devotion-chain')
    return updateChainIgnores(data.id, {add: data.add, remove: data.remove})
  })

/** The chain fixes the audit calls for, without writing anything (the Audit page's Fix chains). */
export const getChainRepairPlanFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getChainRepairPlan} = await import('../../../server/services/devotion-chain')
  return getChainRepairPlan()
})

function numberList(value: unknown): number[] {
  if (!Array.isArray(value)) throw new Error('Expected a list of numbers')
  return value.map((n) => {
    const num = Number(n)
    if (!Number.isInteger(num) || num <= 0) throw new Error('Expected a list of numbers')
    return num
  })
}

/** Write the chosen chain fixes; a chain that changed since the plan was made is skipped. */
export const applyChainRepairsFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const repairs = fields(data).repairs
    if (!Array.isArray(repairs)) throw new Error('Expected repairs')
    return {
      repairs: repairs.map((r: unknown) => {
        const repair = fields(r)
        return {id: Number(repair.id), oldChain: numberList(repair.oldChain), newChain: numberList(repair.newChain)}
      }),
    }
  })
  .handler(async ({data}) => {
    const {applyChainRepairs} = await import('../../../server/services/devotion-chain')
    return applyChainRepairs(data.repairs)
  })

/** Mark guest devotionals as re-airs of earlier ones by the same speaker. */
export const linkGuestReairsFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const links = fields(data).links
    if (!Array.isArray(links) || links.length === 0) throw new Error('Expected links')
    return {
      links: links.map((l: unknown) => {
        const [id, number] = numberList([fields(l).id, fields(l).number])
        return {id, number}
      }),
    }
  })
  .handler(async ({data}) => {
    const {linkGuestReairs} = await import('../../../server/services/devotion-chain')
    return linkGuestReairs(data.links)
  })

// --- Passage pool -------------------------------------------------------------------------------

/** A Claude call; refuses in a sandbox. */
export const generatePassageFn = createServerFn({method: 'POST'}).handler(async () => {
  const {generateOnePassage} = await import('../../../server/services/devotion-passage-pool')
  return generateOnePassage()
})

/** A Claude call; refuses in a sandbox. */
export const generatePoolPassagesFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {generatePoolPassages} = await import('../../../server/services/devotion-passage-pool')
    return generatePoolPassages(data)
  })

export const getPoolFn = createServerFn({method: 'GET'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {listPoolPassages} = await import('../../../server/services/devotion-passage-pool')
    return listPoolPassages(data)
  })

export const assignPoolPassageFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {passageId: input.passageId as number, devotionId: input.devotionId as number}
  })
  .handler(async ({data}) => {
    const {assignPoolPassage} = await import('../../../server/services/devotion-passage-pool')
    return assignPoolPassage(data.passageId, data.devotionId)
  })

/** Generates any shortfall with Claude, which refuses in a sandbox. */
export const pullPassagesForScanFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {pullPassagesForScan} = await import('../../../server/services/devotion-passage-pool')
    return pullPassagesForScan(data)
  })

export const updatePoolPassageFn = createServerFn({method: 'POST'})
  .validator(idAndBody)
  .handler(async ({data}) => {
    const {updatePoolPassage} = await import('../../../server/services/devotion-passage-pool')
    return updatePoolPassage(data.id, data.data)
  })

export const clearUnusedPoolPassagesFn = createServerFn({method: 'POST'}).handler(async () => {
  const {clearUnusedPoolPassages} = await import('../../../server/services/devotion-passage-pool')
  return clearUnusedPoolPassages()
})

export const deletePoolPassageFn = createServerFn({method: 'POST'})
  .validator(idField)
  .handler(async ({data}) => {
    const {deletePoolPassage} = await import('../../../server/services/devotion-passage-pool')
    return deletePoolPassage(data.id)
  })

// --- Scanning -----------------------------------------------------------------------------------

export const getScanDraftsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listScanDrafts} = await import('../../../server/services/devotion-scan')
  return listScanDrafts()
})

export const getScanDraftFn = createServerFn({method: 'GET'})
  .validator(idField)
  .handler(async ({data}) => {
    const {getScanDraft} = await import('../../../server/services/devotion-scan')
    return getScanDraft(data.id)
  })

/** The body may carry the sheet image as a base64 data URL (Express took up to 20 MB of JSON). */
export const createScanDraftFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {createScanDraft} = await import('../../../server/services/devotion-scan')
    return createScanDraft(data)
  })

export const updateScanDraftFn = createServerFn({method: 'POST'})
  .validator(idAndBody)
  .handler(async ({data}) => {
    const {updateScanDraft} = await import('../../../server/services/devotion-scan')
    return updateScanDraft(data.id, data.data)
  })

export const deleteScanDraftFn = createServerFn({method: 'POST'})
  .validator(idField)
  .handler(async ({data}) => {
    const {deleteScanDraft} = await import('../../../server/services/devotion-scan')
    return deleteScanDraft(data.id)
  })

/** Claude Vision on a base64 image; any failure (a sandbox refusal too) is a 500 with its message. */
export const parseScanImageFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {parseScanImage} = await import('../../../server/services/devotion-scan')
    return parseScanImage(data)
  })

export const validateParsedScanFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {validateParsedScan} = await import('../../../server/services/devotion-scan')
    return validateParsedScan(data)
  })

export const checkExistingNumbersFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({numbers: fields(data).numbers}))
  .handler(async ({data}) => {
    const {checkExistingNumbers} = await import('../../../server/services/devotion-scan')
    return checkExistingNumbers(data.numbers)
  })

export const importParsedDevotionsFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({devotions: fields(data).devotions}))
  .handler(async ({data}) => {
    const {importParsedDevotions} = await import('../../../server/services/devotion-scan')
    return importParsedDevotions(data.devotions)
  })

export const enrichParsedDevotionsFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({devotions: fields(data).devotions}))
  .handler(async ({data}) => {
    const {enrichParsedDevotions} = await import('../../../server/services/devotion-scan')
    return enrichParsedDevotions(data.devotions)
  })

// --- Backfilling missing devotions from YouTube -------------------------------------------------

export const getBackfillCandidatesFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listBackfillCandidates} = await import('../../../server/services/devotion-backfill')
  return listBackfillCandidates()
})

/** Public YouTube reads only, so it works in a sandbox too. */
export const lookupBackfillVideoFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({number: fields(data).number}))
  .handler(async ({data}) => {
    const {lookupBackfillVideo} = await import('../../../server/services/devotion-backfill')
    return lookupBackfillVideo(data.number)
  })

/** A transcript read and a Claude call; refuses in a sandbox. */
export const suggestBackfillReferenceFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({videoId: fields(data).videoId}))
  .handler(async ({data}) => {
    const {suggestBackfillReference} = await import('../../../server/services/devotion-backfill')
    return suggestBackfillReference(data.videoId)
  })

export const createBackfillDevotionsFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({rows: fields(data).rows}))
  .handler(async ({data}) => {
    const {createBackfillDevotions} = await import('../../../server/services/devotion-backfill')
    return createBackfillDevotions(data.rows)
  })

// --- Devotion History (plans/central-flock-mcp.md decision 37) -----------------------------------

export const getDevotionHistoryFn = createServerFn({method: 'GET'})
  .validator(pageInput)
  .handler(async ({data}) => (await import('../../../server/services/devotion-history')).listDevotionHistory(data))

export const undoDevotionChangeFn = createServerFn({method: 'POST'}).handler(async () =>
  (await import('../../../server/services/devotion-history')).undoDevotionChange(),
)

export const redoDevotionChangeFn = createServerFn({method: 'POST'}).handler(async () =>
  (await import('../../../server/services/devotion-history')).redoDevotionChange(),
)

export const restoreDevotionsFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/devotion-history')).restoreDevotionsTo(data.id))
