import {afterEach, describe, expect, it, vi} from 'vitest'

const captureException = vi.hoisted(() => vi.fn())
vi.mock('@/lib/sentry', () => ({Sentry: {captureException}}))

const {createQueryClient} = await import('./query-client')

function domError(name: string): Error {
  const error = new Error('The request is not allowed by the user agent')
  error.name = name
  return error
}

async function failMutation(error: Error): Promise<void> {
  const client = createQueryClient()
  const mutation = client.getMutationCache().build(client, {
    mutationFn: () => Promise.reject(error),
  })
  await mutation.execute(undefined).catch(() => {})
}

describe('createQueryClient', () => {
  afterEach(() => captureException.mockClear())

  it("doesn't report a cancelled passkey prompt to Sentry", async () => {
    await failMutation(domError('NotAllowedError'))
    expect(captureException).not.toHaveBeenCalled()
  })

  it('reports other mutation errors', async () => {
    await failMutation(new Error('Passkey could not be saved'))
    expect(captureException).toHaveBeenCalledTimes(1)
  })
})
