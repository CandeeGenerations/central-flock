import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type QuoteBody,
  aiTagQuote,
  createQuote,
  deleteQuote,
  deleteQuoteSearch,
  getQuote,
  getQuoteSearch,
  listQuoteAuthors,
  listQuoteSearches,
  listQuotes,
  researchQuoteTopic,
  runQuoteSearchMusic,
  runQuoteSearchQuotes,
  updateQuote,
} from '../services/quotes.js'

// The handlers live in server/services/quotes.ts, which the Start server functions
// (src/lib/server-fns/quotes.functions.ts) call too.
export const quotesRouter = Router()

const param = (value: string | string[] | undefined) => parseInt(String(value))

// GET /api/quotes/authors — distinct author list for filter dropdown
quotesRouter.get(
  '/authors',
  asyncHandler(async (_req, res) => {
    res.json(listQuoteAuthors())
  }),
)

// GET /api/quotes/searches — paginated recent searches
quotesRouter.get(
  '/searches',
  asyncHandler(async (req, res) => {
    res.json(listQuoteSearches(req.query))
  }),
)

// GET /api/quotes/searches/:id — single search detail (rehydrated)
quotesRouter.get(
  '/searches/:id',
  asyncHandler(async (req, res) => {
    res.json(getQuoteSearch(param(req.params.id)))
  }),
)

// DELETE /api/quotes/searches/:id — remove a saved search
quotesRouter.delete(
  '/searches/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteQuoteSearch(param(req.params.id)))
  }),
)

// POST /api/quotes/research — run AI topic research (quote portion inline).
// Music portion runs separately via POST /searches/:id/music.
quotesRouter.post(
  '/research',
  asyncHandler(async (req, res) => {
    res.json(await researchQuoteTopic(req.body))
  }),
)

// POST /api/quotes/searches/:id/music — run the music portion for an existing search.
quotesRouter.post(
  '/searches/:id/music',
  asyncHandler(async (req, res) => {
    res.json(await runQuoteSearchMusic(param(req.params.id)))
  }),
)

// POST /api/quotes/searches/:id/quotes — run the quote portion for an existing (music-only) search.
quotesRouter.post(
  '/searches/:id/quotes',
  asyncHandler(async (req, res) => {
    res.json(await runQuoteSearchQuotes(param(req.params.id)))
  }),
)

// POST /api/quotes/ai-tags — generate summary + tags for a quote via AI
quotesRouter.post(
  '/ai-tags',
  asyncHandler(async (req, res) => {
    res.json(await aiTagQuote(req.body))
  }),
)

// GET /api/quotes — paginated list with search + filters
quotesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(listQuotes(req.query))
  }),
)

// GET /api/quotes/:id — single quote detail
quotesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getQuote(param(req.params.id)))
  }),
)

// POST /api/quotes — manual create
quotesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createQuote(req.body as QuoteBody))
  }),
)

// PATCH /api/quotes/:id — edit an existing quote
quotesRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateQuote(param(req.params.id), req.body as QuoteBody))
  }),
)

// DELETE /api/quotes/:id — delete a quote
quotesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteQuote(param(req.params.id)))
  }),
)
