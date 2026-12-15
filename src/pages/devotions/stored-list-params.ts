import type {PageSize} from '@/components/ui/pagination'
import {readPersistedState} from '@/hooks/use-persisted-state'
import type {DevotionListFilters, PassagePoolFilter} from '@/lib/queries/devotions'
import type {GwendolynListParams} from '@/lib/queries/gwendolyn-devotions'

// The queries the Devotions list pages open with, from the filters they keep in localStorage, so
// their route loaders can fetch them first. The keys and defaults match each page's
// usePersistedState calls. Kept out of the pages so a route file importing them does not pull the
// page into the main chunk (ADR 0036).

/** devotion-list-page.tsx */
export function storedDevotionListFilters(): DevotionListFilters {
  return {
    search: readPersistedState('devotions.search', ''),
    types: readPersistedState<string[]>('devotions.typeFilters', []),
    status: readPersistedState('devotions.statusFilter', 'all'),
    pipeline: readPersistedState<string[]>('devotions.pipelineFilters', []),
    flagged: readPersistedState('devotions.flaggedFilter', 'all'),
    months: readPersistedState<string[]>('devotions.monthFilters', []),
    page: readPersistedState('devotions.page', 1),
    pageSize: readPersistedState<number>('devotions.size', 50),
    sort: readPersistedState<'date' | 'number'>('devotions.sort', 'date'),
    sortDir: readPersistedState<'asc' | 'desc'>('devotions.sortDir', 'desc'),
  }
}

/** devotion-passages-page.tsx */
export function storedPassagesFilter(): PassagePoolFilter {
  return readPersistedState<PassagePoolFilter>('passages.filter.used', 'available')
}

/** gwendolyn-list-page.tsx */
export function storedGwendolynListParams(): GwendolynListParams {
  return {
    search: readPersistedState('gwend-list-search', ''),
    status: readPersistedState('gwend-list-status', 'all'),
    page: readPersistedState('gwend-list-page', 1),
    size: readPersistedState<PageSize>('gwend-list-size', 25),
  }
}
