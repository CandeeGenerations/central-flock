import {queryKeys} from '@/lib/query-keys'
import type {SearchProvider} from '@/lib/search/registry'
import {type HymnRow, fetchAllHymns} from '@/lib/specials-api'
import {Music} from 'lucide-react'

export const hymnsProvider: SearchProvider<HymnRow> = {
  id: 'hymns',
  label: 'Hymns',
  icon: Music,
  priority: 72,
  // Same rows and entry as the Specials song picker (specialsQueries.allHymns()).
  queryKey: queryKeys.hymnsAll,
  fetch: fetchAllHymns,
  toItems: (rows) =>
    rows.map((h) => {
      const bookLabel = h.book === 'burgundy' ? 'Burgundy' : 'Silver'
      return {
        id: `hymns-${h.id}`,
        label: h.title,
        subtitle: [`${bookLabel} #${h.number}`, h.author ?? undefined, h.firstLine ?? undefined]
          .filter(Boolean)
          .join(' · '),
        group: 'Hymns',
        icon: Music,
        keywords: [
          h.title,
          h.firstLine ?? '',
          h.refrainLine ?? '',
          h.author ?? '',
          h.composer ?? '',
          h.tune ?? '',
          ...h.topics,
          ...h.scriptureRefs,
        ].filter(Boolean),
        action: ({navigate, close}) => {
          navigate(`/music/hymns?highlight=${h.id}`)
          close()
        },
      }
    }),
}
