import {templatesQueries} from '@/lib/queries/templates'
import {preloadQuery} from '@/lib/route-loaders'
import {TemplateEditPage} from '@/pages/template-edit-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/templates/$id/edit')({
  staticData: {pageName: 'Edit Template'},
  loader: ({context, params}) => preloadQuery(context, templatesQueries.detail(params.id)),
  component: TemplateEditPage,
})
