import {rsvpQueries} from '@/lib/queries/rsvp'
import {preloadQuery} from '@/lib/route-loaders'
import {RsvpDetailPage} from '@/pages/rsvp/rsvp-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/rsvp/$id')({
  staticData: {pageName: 'RSVP List'},
  loader: ({context, params}) => preloadQuery(context, rsvpQueries.detail(params.id)),
  component: RsvpDetailPage,
})
