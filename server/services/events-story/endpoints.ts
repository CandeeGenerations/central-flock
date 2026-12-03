import {HttpError} from '../../lib/http-error.js'
import {addDays} from '../../lib/repeat-rules.js'
import {MAX_DAYS_AHEAD, earliestMinute, zonedNow} from './post-time.js'
import {
  LateApprovalError,
  RunInputError,
  type RunRow,
  approveRun,
  discardRun,
  draftFromEditing,
  findOpenRun,
  getRun,
  hoursFor,
  listPastRuns,
  listStoryWeeks,
  loadCandidates,
  prepareRun,
  redraftRun,
  reopenEditing,
  retryRun,
  runLines,
  saveEditing,
  scheduledInWeekOf,
  startEditing,
} from './run.js'

// The Events Story screens' calls, as /api/events-story answers them: a run as the UI reads it
// (`present`), a RunInputError as a 400, a late approval as a suggestion. Served by
// server/routes/events-story.ts (Express, the legacy entry) and, under TanStack Start, by the server
// functions in src/lib/server-fns/events-story.functions.ts.
//
// Drafting and scheduling run in the background after the call returns (run.ts); their progress and
// outcome live in the run row, which the UI polls (getStoryRun / getOpenStoryRun) and boot recovery
// (recoverInterruptedRuns) reads, so a run started from either entry is visible to both. The only
// in-memory state, the best-times and Connection caches, is in processState() (run.ts).

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function present(run: RunRow) {
  const {linesJson: _linesJson, ...rest} = run
  return {...rest, lines: runLines(run)}
}

export type PresentedRun = ReturnType<typeof present>

/** Runs `fn`, answering a RunInputError (bad input, wrong state, unknown run) as a 400 with its message. */
function inputErrorsAs400<T>(fn: () => T): T {
  try {
    return fn()
  } catch (error) {
    if (error instanceof RunInputError) throw new HttpError(400, error.message)
    throw error
  }
}

async function inputErrorsAs400Async<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof RunInputError) throw new HttpError(400, error.message)
    throw error
  }
}

type Query = Record<string, unknown>

/** GET /api/events-story/weeks: New Story, step 1 (no Canva or Metricool calls). */
export function getStoryWeeks() {
  const {weeks, ...rest} = listStoryWeeks()
  return {...rest, weeks: weeks.map((w) => ({...w, scheduled: w.scheduled.map(present)}))}
}

/** GET /api/events-story/prepare: Connection check, default post day/time in the week, the candidates. */
export function prepareStory(query: Query) {
  const param = (name: string) =>
    typeof query[name] === 'string' && DATE_RE.test(query[name] as string) ? (query[name] as string) : undefined
  return inputErrorsAs400Async(() => prepareRun({date: param('date'), week: param('week'), fresh: query.fresh === '1'}))
}

/** GET /api/events-story/day: re-pick for a chosen date (override): best hours and candidates for it. */
export async function getStoryDay(query: Query) {
  const date = typeof query.date === 'string' ? query.date : ''
  const now = zonedNow(new Date())
  if (!DATE_RE.test(date) || date < now.date || date > addDays(now.date, MAX_DAYS_AHEAD)) {
    throw new HttpError(400, `Pick a date between today and ${MAX_DAYS_AHEAD} days ahead`)
  }
  const {hours, source} = await hoursFor(date, now)
  return {
    postDate: date,
    earliestMinute: earliestMinute(date, now),
    hours,
    hoursSource: source,
    candidates: loadCandidates(date),
    scheduledThatWeek: scheduledInWeekOf(date),
  }
}

/** GET /api/events-story/runs/open: the one open run (editing → failed), or null. */
export function getOpenStoryRun(): PresentedRun | null {
  const run = findOpenRun()
  return run ? present(run) : null
}

/** GET /api/events-story/runs: Past Stories, paginated. */
export function listStoryRuns(query: Query) {
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10))
  const {runs, total} = listPastRuns(page, pageSize)
  return {runs: runs.map(present), total, page, pageSize}
}

/** GET /api/events-story/runs/:id: what the progress poll reads. */
export function getStoryRun(id: number): PresentedRun {
  const run = getRun(id)
  if (!run) throw new HttpError(404, 'Story Run not found')
  return present(run)
}

type RunInput = Parameters<typeof startEditing>[0]

/** POST /api/events-story/runs (201): the picker opened; create the 'editing' run that autosaves it. */
export function startStoryRun(body: RunInput | undefined): PresentedRun {
  return inputErrorsAs400(() => present(startEditing(body ?? {})))
}

/** PUT /api/events-story/runs/:id: autosave while editing. */
export function saveStoryRun(id: number, body: RunInput | undefined): PresentedRun {
  return inputErrorsAs400(() => present(saveEditing(id, body ?? {})))
}

/** POST /api/events-story/runs/:id/draft: "Make draft". Canva runs in the background; poll the run. */
export function draftStoryRun(id: number, body: RunInput | undefined): PresentedRun {
  return inputErrorsAs400(() => present(draftFromEditing(id, body ?? {})))
}

/** POST /api/events-story/runs/:id/edit: "Edit events" from a draft (its Canva changes discarded). */
export function reopenStoryRun(id: number): Promise<PresentedRun> {
  return inputErrorsAs400Async(async () => present(await reopenEditing(id)))
}

export type ApproveOutcome =
  {ok: true; run: PresentedRun} | {ok: false; late: true; suggestion: {postDate: string; postMinute: number} | null}

/**
 * POST /api/events-story/runs/:id/approve. When the chosen time has passed, the answer is a suggested
 * new time (Express: 409 with `{error, late, suggestion}`), which the client resends as `postDate`/
 * `postMinute` once Tyler confirms it. Scheduling runs in the background; poll the run.
 */
export async function approveStoryRun(id: number, body: Parameters<typeof approveRun>[1] | undefined) {
  try {
    return {ok: true, run: await inputErrorsAs400Async(async () => present(await approveRun(id, body ?? {})))} as const
  } catch (error) {
    if (error instanceof LateApprovalError) return {ok: false, late: true, suggestion: error.suggestion} as const
    throw error
  }
}

/** The 409 message Express answers a late approval with. */
export const LATE_APPROVAL_MESSAGE = new LateApprovalError(null).message

/** POST /api/events-story/runs/:id/retry */
export function retryStoryRun(id: number): PresentedRun {
  return inputErrorsAs400(() => present(retryRun(id)))
}

/** POST /api/events-story/runs/:id/discard */
export function discardStoryRun(id: number): Promise<PresentedRun> {
  return inputErrorsAs400Async(async () => present(await discardRun(id)))
}

/** POST /api/events-story/runs/:id/redraft */
export function redraftStoryRun(id: number): PresentedRun {
  return inputErrorsAs400(() => present(redraftRun(id)))
}
