import {collectionsFor} from '@/lib/collections'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {preloadQuery} from '@/lib/route-loaders'
import {RsvpDetailPage} from '@/pages/rsvp/rsvp-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/rsvp/$id')({
  staticData: {pageName: 'RSVP List'},
  // The list, and its entries as a collection (they read through the same query, so one request).
  loader: ({context, params}) =>
    Promise.all([
      preloadQuery(context, rsvpQueries.detail(params.id)),
      Number.isFinite(Number(params.id)) &&
        collectionsFor(context.queryClient).rsvpEntries(Number(params.id)).preload(),
    ]),
  component: RsvpDetailPage,
})
