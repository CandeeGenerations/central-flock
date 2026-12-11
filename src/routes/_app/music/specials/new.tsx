import {SpecialNewPage} from '@/pages/music/special-new-page'
import {createFileRoute} from '@tanstack/react-router'

// Matched before /music/specials/$id: TanStack Router ranks a static segment above a param.
export const Route = createFileRoute('/_app/music/specials/new')({
  staticData: {pageName: 'New Special'},
  component: SpecialNewPage,
})
