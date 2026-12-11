import {hymnsQueries} from '@/lib/queries/hymns'
import {preloadQuery} from '@/lib/route-loaders'
import {HymnsPrepPage} from '@/pages/music/hymns-prep-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/music/hymns/')({
  staticData: {pageName: 'Hymns'},
  // The Recent chips under the form.
  loader: ({context}) => preloadQuery(context, hymnsQueries.searches({pageSize: 8})),
  component: HymnsPrepPage,
})
