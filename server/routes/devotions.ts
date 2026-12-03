import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  fixChainRoot,
  getChainAudit,
  getDevotionAudit,
  insertIntoChain,
  updateChainIgnores,
} from '../services/devotion-chain.js'
import {
  assignPoolPassage,
  clearUnusedPoolPassages,
  deletePoolPassage,
  generateOnePassage,
  generatePoolPassages,
  listPoolPassages,
  pullPassagesForScan,
  updatePoolPassage,
} from '../services/devotion-passage-pool.js'
import {
  addDevotionTimestamps,
  analyzeBibleVerses,
  checkDevotionSwap,
  createDevotion,
  deleteDevotion,
  getDevotion,
  getDevotionMonths,
  getDevotionsByNumbers,
  getNextDevotionNumber,
  getTylerPrevious,
  importDevotionsWorkbook,
  importPublishingGuide,
  listDevotions,
  swapDevotions,
  toggleDevotionField,
  updateDevotion,
} from '../services/devotion-records.js'
import {
  checkExistingNumbers,
  cleanupOrphanedScanImages,
  createScanDraft,
  deleteScanDraft,
  enrichParsedDevotions,
  getScanDraft,
  importParsedDevotions,
  listScanDrafts,
  parseScanImage,
  updateScanDraft,
  validateParsedScan,
} from '../services/devotion-scan.js'
import {
  getDevotionStats,
  getDuplicateScriptures,
  getScriptureStats,
  getSpeakerStats,
  lookupScripture,
} from '../services/devotion-stats.js'

// /api/devotions for the legacy entry. The logic lives in the services above, which the server
// functions in src/lib/server-fns/devotions.functions.ts call too; a service's HttpError answers
// with its status and `{error}` through asyncHandler. Order matters: literal paths come before
// '/:id' (and '/pool/unused' before '/pool/:id').

export {cleanupOrphanedScanImages}

export const devotionsRouter = Router()

devotionsRouter.get(
  '/audit',
  asyncHandler(async (_req, res) => {
    res.json(getDevotionAudit())
  }),
)

devotionsRouter.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    res.json(getDevotionStats())
  }),
)

devotionsRouter.get(
  '/stats/scriptures',
  asyncHandler(async (req, res) => {
    res.json(getScriptureStats(req.query))
  }),
)

devotionsRouter.get(
  '/scriptures/duplicates',
  asyncHandler(async (_req, res) => {
    res.json(getDuplicateScriptures())
  }),
)

devotionsRouter.get(
  '/by-numbers',
  asyncHandler(async (req, res) => {
    res.json(getDevotionsByNumbers(req.query.numbers))
  }),
)

devotionsRouter.get(
  '/tyler-previous',
  asyncHandler(async (_req, res) => {
    res.json(getTylerPrevious())
  }),
)

devotionsRouter.get(
  '/scriptures/lookup',
  asyncHandler(async (req, res) => {
    res.json(lookupScripture(req.query))
  }),
)

devotionsRouter.get(
  '/stats/speakers',
  asyncHandler(async (_req, res) => {
    res.json(getSpeakerStats())
  }),
)

devotionsRouter.get(
  '/months',
  asyncHandler(async (_req, res) => {
    res.json(getDevotionMonths())
  }),
)

devotionsRouter.get(
  '/next-number',
  asyncHandler(async (_req, res) => {
    res.json(getNextDevotionNumber())
  }),
)

devotionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await listDevotions(req.query))
  }),
)

devotionsRouter.get(
  '/scan-drafts',
  asyncHandler(async (_req, res) => {
    res.json(listScanDrafts())
  }),
)

devotionsRouter.get(
  '/scan-drafts/:id',
  asyncHandler(async (req, res) => {
    res.json(getScanDraft(Number(req.params.id)))
  }),
)

devotionsRouter.post(
  '/scan-drafts',
  asyncHandler(async (req, res) => {
    res.status(201).json(createScanDraft(req.body))
  }),
)

devotionsRouter.put(
  '/scan-drafts/:id',
  asyncHandler(async (req, res) => {
    res.json(updateScanDraft(Number(req.params.id), req.body))
  }),
)

devotionsRouter.delete(
  '/scan-drafts/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteScanDraft(Number(req.params.id)))
  }),
)

devotionsRouter.post(
  '/scan-drafts/cleanup',
  asyncHandler(async (_req, res) => {
    res.json(cleanupOrphanedScanImages())
  }),
)

devotionsRouter.post(
  '/generate-passage',
  asyncHandler(async (_req, res) => {
    res.json(await generateOnePassage())
  }),
)

devotionsRouter.post(
  '/pool/generate',
  asyncHandler(async (req, res) => {
    res.json(await generatePoolPassages(req.body))
  }),
)

devotionsRouter.get(
  '/pool',
  asyncHandler(async (req, res) => {
    res.json(listPoolPassages(req.query))
  }),
)

devotionsRouter.post(
  '/pool/assign',
  asyncHandler(async (req, res) => {
    const {passageId, devotionId} = req.body as {passageId: number; devotionId: number}
    res.json(assignPoolPassage(passageId, devotionId))
  }),
)

devotionsRouter.post(
  '/pool/pull-for-scan',
  asyncHandler(async (req, res) => {
    res.json(await pullPassagesForScan(req.body))
  }),
)

devotionsRouter.put(
  '/pool/:id',
  asyncHandler(async (req, res) => {
    res.json(updatePoolPassage(Number(req.params.id), req.body))
  }),
)

devotionsRouter.delete(
  '/pool/unused',
  asyncHandler(async (_req, res) => {
    res.json(clearUnusedPoolPassages())
  }),
)

devotionsRouter.delete(
  '/pool/:id',
  asyncHandler(async (req, res) => {
    res.json(deletePoolPassage(Number(req.params.id)))
  }),
)

devotionsRouter.get(
  '/:id/chain-audit',
  asyncHandler(async (req, res) => {
    res.json(getChainAudit(Number(req.params.id)))
  }),
)

devotionsRouter.post(
  '/:id/chain-insert',
  asyncHandler(async (req, res) => {
    res.json(insertIntoChain(Number(req.params.id), req.body ?? {}))
  }),
)

devotionsRouter.post(
  '/:id/chain-fix-root',
  asyncHandler(async (req, res) => {
    res.json(fixChainRoot(Number(req.params.id)))
  }),
)

devotionsRouter.post(
  '/:id/chain-ignore',
  asyncHandler(async (req, res) => {
    res.json(updateChainIgnores(Number(req.params.id), req.body ?? {}))
  }),
)

devotionsRouter.get(
  '/:id/swap-check',
  asyncHandler(async (req, res) => {
    res.json(checkDevotionSwap(Number(req.params.id), Number(req.query.targetId)))
  }),
)

devotionsRouter.post(
  '/:id/swap',
  asyncHandler(async (req, res) => {
    res.json(swapDevotions(Number(req.params.id), Number((req.body as {targetId?: number}).targetId)))
  }),
)

devotionsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getDevotion(Number(req.params.id)))
  }),
)

devotionsRouter.post(
  '/bible-verses',
  asyncHandler(async (req, res) => {
    res.json(await analyzeBibleVerses((req.body as {url?: unknown}).url))
  }),
)

devotionsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createDevotion(req.body))
  }),
)

devotionsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateDevotion(Number(req.params.id), req.body))
  }),
)

devotionsRouter.post(
  '/timestamps',
  asyncHandler(async (req, res) => {
    res.json(addDevotionTimestamps(req.body))
  }),
)

devotionsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteDevotion(Number(req.params.id)))
  }),
)

devotionsRouter.patch(
  '/:id/toggle/:field',
  asyncHandler(async (req, res) => {
    res.json(toggleDevotionField(Number(req.params.id), String(req.params.field)))
  }),
)

devotionsRouter.post(
  '/import',
  asyncHandler(async (req, res) => {
    res.json(await importDevotionsWorkbook(req.body))
  }),
)

devotionsRouter.post(
  '/import-guide',
  asyncHandler(async (req, res) => {
    res.json(importPublishingGuide((req.body as {entries?: unknown}).entries))
  }),
)

devotionsRouter.post(
  '/parse-image',
  asyncHandler(async (req, res) => {
    res.json(await parseScanImage(req.body))
  }),
)

devotionsRouter.post(
  '/validate-parsed',
  asyncHandler(async (req, res) => {
    res.json(validateParsedScan(req.body))
  }),
)

devotionsRouter.post(
  '/check-existing',
  asyncHandler(async (req, res) => {
    res.json(checkExistingNumbers((req.body as {numbers?: unknown}).numbers))
  }),
)

devotionsRouter.post(
  '/import-parsed',
  asyncHandler(async (req, res) => {
    res.json(importParsedDevotions((req.body as {devotions?: unknown}).devotions))
  }),
)

devotionsRouter.post(
  '/enrich-parsed',
  asyncHandler(async (req, res) => {
    res.json(enrichParsedDevotions((req.body as {devotions?: unknown}).devotions))
  }),
)
