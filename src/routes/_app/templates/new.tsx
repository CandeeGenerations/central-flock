import {TemplateEditPage} from '@/pages/template-edit-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/templates/new')({
  staticData: {pageName: 'New Template'},
  component: TemplateEditPage,
})
