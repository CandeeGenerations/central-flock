import {describe, expect, it} from 'vitest'

import {appVersionInfo} from './app-version'

describe('appVersionInfo', () => {
  it('shows the release and links to it in production', () => {
    expect(appVersionInfo('1.0.1', '46bc5e5', true)).toEqual({
      label: 'v1.0.1',
      href: 'https://github.com/CandeeGenerations/central-flock/releases/tag/v1.0.1',
      title: 'Central Flock v1.0.1',
    })
  })

  it('adds the commit and links to it outside production', () => {
    const info = appVersionInfo('1.0.1', '46bc5e5', false)
    expect(info.label).toBe('v1.0.1 · 46bc5e5')
    expect(info.href).toBe('https://github.com/CandeeGenerations/central-flock/commit/46bc5e5')
  })

  it('has no link outside production without a commit (the local dev server)', () => {
    expect(appVersionInfo('1.0.1', undefined, false)).toMatchObject({label: 'v1.0.1', href: undefined})
  })
})
