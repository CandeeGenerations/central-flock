import type {Request, Response} from 'express'
import {describe, expect, it, vi} from 'vitest'

import {HttpError} from './http-error.js'
import {asyncHandler} from './route-helpers.js'
import {SandboxBlockedError} from './sandbox.js'

vi.mock('@sentry/node', () => ({captureException: vi.fn()}))

function run(error: unknown): Promise<{status: number; body: unknown}> {
  return new Promise((resolve) => {
    let status = 200
    const res = {
      status: (code: number) => {
        status = code
        return res
      },
      json: (body: unknown) => resolve({status, body}),
    } as unknown as Response
    asyncHandler(async () => {
      throw error
    })({} as Request, res)
  })
}

describe('asyncHandler', () => {
  it("answers a service's HttpError with its status and message, extra fields alongside", async () => {
    expect(await run(new HttpError(404, 'Message not found'))).toEqual({
      status: 404,
      body: {error: 'Message not found'},
    })
    expect(await run(new HttpError(400, 'No calendars configured.', {unconfigured: true}))).toEqual({
      status: 400,
      body: {error: 'No calendars configured.', unconfigured: true},
    })
  })

  it('keeps the sandbox refusal and the 500 for anything else', async () => {
    const sandbox = await run(new SandboxBlockedError('webhook', 'webhooks'))
    expect(sandbox.status).toBe(409)
    expect(await run(new Error('boom'))).toEqual({status: 500, body: {error: 'boom'}})
  })
})
