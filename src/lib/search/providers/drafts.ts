import {type Draft, fetchDrafts} from '@/lib/api'
import {draftsQueries} from '@/lib/queries/drafts'
import type {SearchProvider} from '@/lib/search/registry'
import {FileEdit} from 'lucide-react'

export const draftsProvider: SearchProvider<Draft> = {
  id: 'drafts',
  label: 'Drafts',
  icon: FileEdit,
  priority: 70,
  // Same entry as draftsQueries.list(), so the palette shares the screens' cache and their invalidations.
  queryKey: draftsQueries.list().queryKey,
  fetch: () => fetchDrafts(),
  toItems: (rows) =>
    rows.map((d) => {
      const label = d.name?.trim() || d.content.slice(0, 60) || `Draft #${d.id}`
      const groupLabel = d.groupNames.join(', ')
      return {
        id: `drafts-${d.id}`,
        label,
        subtitle: groupLabel ? `to ${groupLabel}` : d.content.slice(0, 80),
        group: 'Drafts',
        icon: FileEdit,
        keywords: [d.name ?? '', d.content.slice(0, 200), groupLabel].filter(Boolean),
        action: ({navigate, close}) => {
          navigate(`/messages/compose?draftId=${d.id}`)
          close()
        },
      }
    }),
}
