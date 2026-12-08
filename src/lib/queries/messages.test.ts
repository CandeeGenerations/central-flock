import {queryKeys} from '@/lib/query-keys'
import {draftsProvider} from '@/lib/search/providers/drafts'
import {messagesProvider} from '@/lib/search/providers/messages'
import {templatesProvider} from '@/lib/search/providers/templates'
import {describe, expect, it} from 'vitest'

import {draftsQueries} from './drafts'
import {globalVariablesQueries} from './global-variables'
import {messagesQueries} from './messages'
import {templatesQueries} from './templates'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('messages, drafts, templates and global variables queries', () => {
  it('give a message, draft or template one cache entry whether the id is a number or a param', () => {
    expect(messagesQueries.detail(4).queryKey).toEqual(messagesQueries.detail('4').queryKey)
    expect(draftsQueries.detail(4).queryKey).toEqual(draftsQueries.detail('4').queryKey)
    expect(templatesQueries.detail(4).queryKey).toEqual(templatesQueries.detail('4').queryKey)
  })

  it('match the keys that saves write and invalidate', () => {
    // The composer writes a saved draft with setQueryData(queryKeys.draft(draft.id)) (a number)
    // and reads it back from the ?draftId= search param (a string).
    expect(draftsQueries.detail('12').queryKey).toEqual(queryKeys.draft(12))
    expect(templatesQueries.detail('3').queryKey).toEqual(queryKeys.template(3))
    startsWith(messagesQueries.detail(4).queryKey, queryKeys.message())
  })

  it('treat an empty search as no search, so every unsearched reader shares one entry', () => {
    expect(templatesQueries.list('').queryKey).toEqual(templatesQueries.list().queryKey)
    expect(messagesQueries.list('').queryKey).toEqual(queryKeys.messages())
    expect(draftsQueries.list('').queryKey).toEqual(queryKeys.drafts())
    expect(globalVariablesQueries.list('').queryKey).toEqual(queryKeys.globalVariables())
  })

  it('keep searches under each list prefix, which invalidations use', () => {
    startsWith(messagesQueries.list('bob').queryKey, queryKeys.messages())
    startsWith(draftsQueries.list('bob').queryKey, queryKeys.drafts())
    startsWith(templatesQueries.list('bob').queryKey, queryKeys.templates())
    startsWith(globalVariablesQueries.list('bob').queryKey, queryKeys.globalVariables())
  })

  it('share the command palette entries with the unsearched lists', () => {
    expect(messagesProvider.queryKey).toEqual(messagesQueries.list().queryKey)
    expect(draftsProvider.queryKey).toEqual(draftsQueries.list().queryKey)
    expect(templatesProvider.queryKey).toEqual(templatesQueries.list().queryKey)
  })
})
