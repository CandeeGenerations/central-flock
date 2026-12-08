import {describe, expect, it} from 'vitest'

import {appVersionInfo} from './app-version'

const RELEASE = 'https://github.com/CandeeGenerations/central-flock/releases/tag/v1.0.1'
const COMMIT = 'https://github.com/CandeeGenerations/central-flock/commit/46bc5e5'

describe('appVersionInfo', () => {
  it('shows the release and links to it in production', () => {
    expect(appVersionInfo('1.0.1', '46bc5e5', null)).toEqual({
      label: 'v1.0.1',
      href: RELEASE,
      title: 'Central Flock v1.0.1',
    })
  })

  it('adds the commit on staging, and links to the release', () => {
    expect(appVersionInfo('1.0.1', '46bc5e5', 'staging')).toMatchObject({label: 'v1.0.1 · 46bc5e5', href: RELEASE})
  })

  it('adds the commit in a PR environment, and links to it', () => {
    expect(appVersionInfo('1.0.1', '46bc5e5', 'preview')).toMatchObject({label: 'v1.0.1 · 46bc5e5', href: COMMIT})
  })

  it('links to the release without a commit (the local dev server)', () => {
    expect(appVersionInfo('1.0.1', undefined, 'development')).toMatchObject({label: 'v1.0.1', href: RELEASE})
  })
})
