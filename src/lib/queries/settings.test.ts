import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {authQueries} from './auth'
import {contactsQueries} from './contacts'
import {settingsQueries} from './settings'

describe('settings, contacts and auth queries', () => {
  it('keep the keys the screens and their invalidations used before the factories', () => {
    expect(settingsQueries.all().queryKey).toEqual(['settings'])
    expect(settingsQueries.connections().queryKey).toEqual(['connections'])
    expect(settingsQueries.availableCalendars().queryKey).toEqual(['available-calendars'])
    expect(contactsQueries.mac().queryKey).toEqual(['mac-contacts'])
    expect(contactsQueries.dismissed().queryKey).toEqual(['dismissed-contacts'])
    // AuthGate, the sidebar, the home page and the login page all read and invalidate this one entry.
    expect(authQueries.status().queryKey).toEqual(['auth-status'])
  })

  it('build every key from queryKeys', () => {
    expect(settingsQueries.all().queryKey).toEqual(queryKeys.settings)
    expect(settingsQueries.connections().queryKey).toEqual(queryKeys.connections)
    expect(contactsQueries.mac().queryKey).toEqual(queryKeys.macContacts)
    expect(contactsQueries.dismissed().queryKey).toEqual(queryKeys.dismissedContacts)
    expect(authQueries.status().queryKey).toEqual(queryKeys.authStatus)
  })

  it('leave the auth check on the client defaults (no retry or polling override)', () => {
    const options = authQueries.status()
    expect(options.retry).toBeUndefined()
    expect(options.staleTime).toBeUndefined()
    expect(options.refetchInterval).toBeUndefined()
  })
})
