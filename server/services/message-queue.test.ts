import {describe, expect, it, vi} from 'vitest'

// Under TanStack Start the Express bridge (with the scheduler) and the server functions each load
// their own copy of this module. A fresh import stands in for the second copy: both must see the
// same jobs, or a cancel or resume from one could miss a send started by the other.
describe('message queue', () => {
  it('is shared by every copy of the module in the process', async () => {
    const first = await import('./message-queue.js')
    vi.resetModules()
    const second = await import('./message-queue.js')
    expect(second).not.toBe(first)

    const job = first.createJob(9001)
    expect(second.getJob(9001)).toBe(job)

    second.cancelJob(9001)
    expect(job.cancelled).toBe(true)
    expect(job.status).toBe('cancelled')

    // Job ids stay unique across copies.
    expect(second.createJob(9002).id).not.toBe(job.id)
  })
})
