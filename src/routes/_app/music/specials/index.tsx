import {readPersistedState} from '@/hooks/use-persisted-state'
import {specialsQueries} from '@/lib/queries/specials'
import {preloadQuery} from '@/lib/route-loaders'
import type {SpecialStatus, SpecialType} from '@/lib/specials-api'
import {SpecialsListPage} from '@/pages/music/specials-list-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/music/specials/')({
  staticData: {pageName: 'Specials'},
  // The list as the page will ask for it (its filters are kept in localStorage).
  loader: ({context}) => {
    const statuses = readPersistedState<SpecialStatus[]>('specials.filter.status', [])
    const serviceTimeIds = readPersistedState<string[]>('specials.filter.service', [])
      .map(Number)
      .filter(Number.isInteger)
    const types = readPersistedState<SpecialType[]>('specials.filter.type', [])
    const q = readPersistedState('specials.filter.q', '')
    return preloadQuery(
      context,
      specialsQueries.list({
        status: statuses.length > 0 ? statuses : undefined,
        serviceTimeIds: serviceTimeIds.length > 0 ? serviceTimeIds : undefined,
        type: types.length > 0 ? types : undefined,
        q: q || undefined,
      }),
    )
  },
  component: SpecialsListPage,
})
