import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {deleteHymnSearch, getHymn, getHymnSearch, listHymnSearches, listHymns, suggestHymns} from '../services/hymns.js'

// The handlers live in server/services/hymns.ts, which the Start server functions
// (src/lib/server-fns/hymns.functions.ts) call too.
export const hymnsRouter = Router()

const param = (value: string | string[] | undefined) => parseInt(String(value))

// GET /api/hymns/searches — paginated saved searches
hymnsRouter.get(
  '/searches',
  asyncHandler(async (req, res) => {
    res.json(listHymnSearches(req.query))
  }),
)

// GET /api/hymns/searches/:id — single search detail (rehydrated)
hymnsRouter.get(
  '/searches/:id',
  asyncHandler(async (req, res) => {
    res.json(getHymnSearch(param(req.params.id)))
  }),
)

// DELETE /api/hymns/searches/:id — remove a saved search
hymnsRouter.delete(
  '/searches/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteHymnSearch(param(req.params.id)))
  }),
)

// POST /api/hymns/suggest — run AI hymn suggestion for a sermon
hymnsRouter.post(
  '/suggest',
  asyncHandler(async (req, res) => {
    res.json(await suggestHymns(req.body))
  }),
)

// GET /api/hymns — paginated list of hymns (for browse/debug)
hymnsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(listHymns(req.query))
  }),
)

// GET /api/hymns/:id — single hymn (used by the special-music hymn picker)
hymnsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getHymn(param(req.params.id)))
  }),
)
