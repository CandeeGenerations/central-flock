import {type Response, Router} from 'express'

import {HttpError} from '../lib/http-error.js'
import {asyncHandler} from '../lib/route-helpers.js'
import {
  LATE_APPROVAL_MESSAGE,
  approveStoryRun,
  discardStoryRun,
  draftStoryRun,
  getOpenStoryRun,
  getStoryDay,
  getStoryRun,
  getStoryWeeks,
  listStoryRuns,
  prepareStory,
  redraftStoryRun,
  reopenStoryRun,
  retryStoryRun,
  saveStoryRun,
  startStoryRun,
} from '../services/events-story/endpoints.js'

// The handlers live in server/services/events-story/endpoints.ts, which the Start server functions
// (src/lib/server-fns/events-story.functions.ts) call too.
export const eventsStoryRouter = Router()

// The synchronous routes answer an expected failure with its status and `{error}` and leave anything
// else to Express's error handler, as they always have (they never went through asyncHandler).
function send(res: Response, status: number, fn: () => unknown): void {
  try {
    res.status(status).json(fn())
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
    res.status(error.status).json({error: error.message})
  }
}

// New Story, step 1: the weeks a Story can post in (no Canva/Metricool calls).
eventsStoryRouter.get('/weeks', (_req, res) => {
  res.json(getStoryWeeks())
})

// New Story, step 2: connection check, default post day/time in the chosen week, the 10 candidates.
eventsStoryRouter.get(
  '/prepare',
  asyncHandler(async (req, res) => {
    res.json(await prepareStory(req.query))
  }),
)

// Re-pick for a chosen date (override): best hours + candidates for that day.
eventsStoryRouter.get(
  '/day',
  asyncHandler(async (req, res) => {
    res.json(await getStoryDay(req.query))
  }),
)

// The one open run (editing → failed), or null.
eventsStoryRouter.get('/runs/open', (_req, res) => {
  res.json(getOpenStoryRun())
})

eventsStoryRouter.get('/runs', (req, res) => {
  res.json(listStoryRuns(req.query))
})

eventsStoryRouter.get('/runs/:id', (req, res) => {
  send(res, 200, () => getStoryRun(Number(req.params.id)))
})

// Picker opened: create the 'editing' run that autosaves it.
eventsStoryRouter.post('/runs', (req, res) => {
  send(res, 201, () => startStoryRun(req.body))
})

// Autosave while editing.
eventsStoryRouter.put('/runs/:id', (req, res) => {
  send(res, 200, () => saveStoryRun(Number(req.params.id), req.body))
})

// "Make draft".
eventsStoryRouter.post('/runs/:id/draft', (req, res) => {
  send(res, 200, () => draftStoryRun(Number(req.params.id), req.body))
})

// "Edit events" from a draft: discard its Canva changes, back to the picker.
eventsStoryRouter.post(
  '/runs/:id/edit',
  asyncHandler(async (req, res) => {
    res.json(await reopenStoryRun(Number(req.params.id)))
  }),
)

// Approve. 409 + suggestion when the chosen time has passed (resend with the new postDate/postMinute).
eventsStoryRouter.post(
  '/runs/:id/approve',
  asyncHandler(async (req, res) => {
    const outcome = await approveStoryRun(Number(req.params.id), req.body)
    if (outcome.ok) {
      res.json(outcome.run)
      return
    }
    res.status(409).json({error: LATE_APPROVAL_MESSAGE, late: true, suggestion: outcome.suggestion})
  }),
)

eventsStoryRouter.post('/runs/:id/retry', (req, res) => {
  send(res, 200, () => retryStoryRun(Number(req.params.id)))
})

eventsStoryRouter.post(
  '/runs/:id/discard',
  asyncHandler(async (req, res) => {
    res.json(await discardStoryRun(Number(req.params.id)))
  }),
)

eventsStoryRouter.post('/runs/:id/redraft', (req, res) => {
  send(res, 200, () => redraftStoryRun(Number(req.params.id)))
})
