import {processState} from '../lib/process-state.js'

export interface SendJob {
  id: string
  messageId: number
  status: 'pending' | 'processing' | 'completed' | 'cancelled'
  cancelled: boolean
}

// One per process (see process-state.ts): the scheduler, the Express routes and the server functions
// must all see the same jobs, or a cancel or a resume could miss a send in progress.
const queue = processState('message-queue', () => ({activeJobs: new Map<number, SendJob>(), jobCounter: 0}))

export function createJob(messageId: number): SendJob {
  const job: SendJob = {
    id: `job_${++queue.jobCounter}`,
    messageId,
    status: 'pending',
    cancelled: false,
  }
  queue.activeJobs.set(messageId, job)
  return job
}

export function getJob(messageId: number): SendJob | undefined {
  return queue.activeJobs.get(messageId)
}

export function cancelJob(messageId: number): void {
  const job = queue.activeJobs.get(messageId)
  if (job) {
    job.cancelled = true
    job.status = 'cancelled'
  }
}
