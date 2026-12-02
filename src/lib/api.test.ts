import {afterEach, describe, expect, it, vi} from 'vitest'

import {request} from './api'

function mockResponse(status: number, body: string, contentType = 'application/json') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, {status, headers: {'Content-Type': contentType}})),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request', () => {
  it('throws the server error message for a JSON 500 with an error string', async () => {
    mockResponse(500, JSON.stringify({error: "Contacts got an error: Application isn't running (-600)"}))
    await expect(request('/contacts')).rejects.toThrow("Contacts got an error: Application isn't running (-600)")
  })

  it('throws Server unreachable for a 502, even with a JSON error body', async () => {
    mockResponse(502, JSON.stringify({error: 'Bad gateway'}))
    await expect(request('/contacts')).rejects.toThrow('Server unreachable')
  })

  it('throws Server unreachable for a Cloudflare 522', async () => {
    mockResponse(522, '<html>Connection timed out</html>', 'text/html')
    await expect(request('/contacts')).rejects.toThrow('Server unreachable')
  })

  it('throws Server unreachable for an HTML 500', async () => {
    mockResponse(500, '<html><body>Internal Server Error</body></html>', 'text/html')
    await expect(request('/contacts')).rejects.toThrow('Server unreachable')
  })

  it('throws Server unreachable for a JSON 500 without an error string', async () => {
    mockResponse(500, JSON.stringify({message: 'nope'}))
    await expect(request('/contacts')).rejects.toThrow('Server unreachable')
  })

  it('throws Server unreachable when fetch itself fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    await expect(request('/contacts')).rejects.toThrow('Server unreachable')
  })

  it('still uses the error body for a 4xx', async () => {
    mockResponse(400, JSON.stringify({error: 'Invalid phone number'}))
    await expect(request('/people')).rejects.toThrow('Invalid phone number')
  })
})
