import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {type Alert, sendAlert, testAlertWebhook} from './notify-me.js'

const settings: Record<string, string> = {}
vi.mock('../services/settings.js', () => ({getSetting: (key: string) => settings[key] ?? ''}))

const ALERT_URL = 'https://n8n.example.test/webhook/alert'
const HOOK_URL = 'https://chat.example.test/hooks/abc'
const TEXT_URL = 'https://n8n.example.test/webhook/text'

const alert: Alert = {
  title: '✅ Wed PM 12/2 sermon ready — 13 quotes, 5 reflections',
  text: '**Big Idea:** Finish strong.',
  level: 'success',
  link: 'https://flock.example.test/sermons/social/1',
  fields: [{title: 'Quotes', value: 13}],
}

const fetchSpy = vi.fn()
const original = process.env.CENTRAL_FLOCK_SANDBOX

function respond(...statuses: number[]) {
  for (const status of statuses) fetchSpy.mockResolvedValueOnce(new Response('x', {status}))
}

function calledUrls(): string[] {
  return fetchSpy.mock.calls.map(([url]) => String(url))
}

function bodyOf(call: number): Record<string, unknown> {
  return JSON.parse(String((fetchSpy.mock.calls[call][1] as RequestInit).body))
}

/** sendAlert waits 1, 3 and 6 minutes between retries; run those waits instantly. */
async function run(): Promise<boolean> {
  const pending = sendAlert(alert)
  await vi.runAllTimersAsync()
  return pending
}

beforeEach(() => {
  delete process.env.CENTRAL_FLOCK_SANDBOX
  Object.assign(settings, {alertWebhookUrl: ALERT_URL, mattermostFallbackUrl: HOOK_URL, webhookUrl: TEXT_URL})
  fetchSpy.mockReset()
  vi.stubGlobal('fetch', fetchSpy)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const key of Object.keys(settings)) delete settings[key]
  if (original === undefined) delete process.env.CENTRAL_FLOCK_SANDBOX
  else process.env.CENTRAL_FLOCK_SANDBOX = original
})

describe('sendAlert', () => {
  it('posts once to the n8n alert webhook with the alert and its source', async () => {
    respond(200)
    expect(await run()).toBe(true)
    expect(calledUrls()).toEqual([ALERT_URL])
    expect(bodyOf(0)).toMatchObject({title: alert.title, level: 'success', link: alert.link, source: 'Central Flock'})
  })

  it('retries the n8n webhook before falling back', async () => {
    respond(500, 500, 200)
    expect(await run()).toBe(true)
    expect(calledUrls()).toEqual([ALERT_URL, ALERT_URL, ALERT_URL])
  })

  it('posts straight to the Mattermost hook when n8n keeps failing', async () => {
    respond(500, 500, 500, 500, 200)
    expect(await run()).toBe(true)
    expect(calledUrls()).toEqual([ALERT_URL, ALERT_URL, ALERT_URL, ALERT_URL, HOOK_URL])
    const attachment = (bodyOf(4).attachments as Record<string, unknown>[])[0]
    expect(bodyOf(4)).toMatchObject({channel: 'n8n-alerts', username: 'Central Flock'})
    expect(attachment).toMatchObject({color: '#2EB67D', title: alert.title, title_link: alert.link})
  })

  it('texts the alert when n8n and the hook both fail', async () => {
    respond(500, 500, 500, 500, 500, 200)
    expect(await run()).toBe(true)
    expect(calledUrls().at(-1)).toBe(TEXT_URL)
    expect(String(bodyOf(5).message)).toContain(alert.title)
    expect(String(bodyOf(5).message)).toContain(alert.link)
  })

  it('skips the n8n webhook when alertWebhookUrl is not set', async () => {
    settings.alertWebhookUrl = ''
    respond(200)
    expect(await run()).toBe(true)
    expect(calledUrls()).toEqual([HOOK_URL])
  })

  it('returns false when every channel fails, without throwing', async () => {
    fetchSpy.mockRejectedValue(new Error('offline'))
    expect(await run()).toBe(false)
    expect(calledUrls()).toEqual([ALERT_URL, ALERT_URL, ALERT_URL, ALERT_URL, HOOK_URL, TEXT_URL])
  })
})

describe('testAlertWebhook', () => {
  it('posts once to the alert webhook and reports success as null', async () => {
    respond(200)
    expect(await testAlertWebhook(alert)).toBeNull()
    expect(calledUrls()).toEqual([ALERT_URL])
    expect(bodyOf(0)).toMatchObject({title: alert.title, source: 'Central Flock'})
  })

  it('reports the failure instead of falling back', async () => {
    respond(404)
    expect(await testAlertWebhook(alert)).toMatch(/^Alert webhook returned 404/)
    expect(calledUrls()).toEqual([ALERT_URL])
  })

  it('says so when the setting is empty, without calling anything', async () => {
    settings.alertWebhookUrl = ''
    expect(await testAlertWebhook(alert)).toMatch(/not set/)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
