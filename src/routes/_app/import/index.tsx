import {ImportPage} from '@/pages/import-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/import/')({
  staticData: {pageName: 'Import'},
  component: ImportPage,
})
