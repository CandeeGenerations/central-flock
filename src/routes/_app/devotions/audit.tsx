import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionAuditPage} from '@/pages/devotions/devotion-audit-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/audit')({
  staticData: {pageName: 'Devotion Auditing'},
  loader: ({context}) => preloadQuery(context, devotionsQueries.audit()),
  component: DevotionAuditPage,
})
