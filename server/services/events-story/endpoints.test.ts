import {beforeEach, describe, expect, it, vi} from 'vitest'

import {HttpError} from '../../lib/http-error.js'

// The endpoint layer over run.ts: how a run is presented and how run.ts's errors reach the caller.
const approveRun = vi.fn()
const getRun = vi.fn()
const retryRun = vi.fn()

vi.mock('./run.js', async () => {
  const actual = await vi.importActual<typeof import('./run.js')>('./run.js')
  return {
    ...actual,
    approveRun: (...args: unknown[]) => approveRun(...args),
    getRun: (...args: unknown[]) => getRun(...args),
    retryRun: (...args: unknown[]) => retryRun(...args),
  }
})

const {LateApprovalError, RunInputError} = await import('./run.js')
const {LATE_APPROVAL_MESSAGE, approveStoryRun, getStoryRun, retryStoryRun} = await import('./endpoints.js')

const row = {id: 4, status: 'scheduling', linesJson: '[{"line1":"Picnic"}]', postDate: '2026-12-07'}

beforeEach(() => {
  approveRun.mockReset()
  getRun.mockReset()
  retryRun.mockReset()
})

describe('events-story endpoints', () => {
  it('presents a run with its lines parsed and linesJson dropped', () => {
    getRun.mockReturnValue(row)
    expect(getStoryRun(4)).toEqual({id: 4, status: 'scheduling', postDate: '2026-12-07', lines: [{line1: 'Picnic'}]})
  })

  it('answers an unknown run with a 404', () => {
    getRun.mockReturnValue(undefined)
    expect(() => getStoryRun(9)).toThrow(new HttpError(404, 'Story Run not found'))
  })

  it('answers a RunInputError with a 400 carrying its message', () => {
    retryRun.mockImplementation(() => {
      throw new RunInputError("A scheduled Story Run can't be retried")
    })
    expect(() => retryStoryRun(4)).toThrow(HttpError)
    expect(() => retryStoryRun(4)).toThrow("A scheduled Story Run can't be retried")
  })

  it('returns an approved run, or the suggestion when the time has passed', async () => {
    approveRun.mockResolvedValueOnce(row)
    expect(await approveStoryRun(4, {})).toEqual({
      ok: true,
      run: {id: 4, status: 'scheduling', postDate: '2026-12-07', lines: [{line1: 'Picnic'}]},
    })

    const suggestion = {postDate: '2026-12-08', postMinute: 600}
    approveRun.mockRejectedValueOnce(new LateApprovalError(suggestion))
    expect(await approveStoryRun(4, {})).toEqual({ok: false, late: true, suggestion})
    expect(LATE_APPROVAL_MESSAGE).toBe('The chosen post time has passed')
  })
})
