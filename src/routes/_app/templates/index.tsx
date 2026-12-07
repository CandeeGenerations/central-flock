import {templatesQueries} from '@/lib/queries/templates'
import {preloadQuery} from '@/lib/route-loaders'
import {TemplatesPage} from '@/pages/templates-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/templates/')({
  loader: ({context}) => preloadQuery(context, templatesQueries.list()),
  component: TemplatesPage,
})
