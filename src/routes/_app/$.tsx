import {NotFoundPage} from '@/pages/not-found-page'
import {createFileRoute} from '@tanstack/react-router'

// Any path no other route matches. A splat route under the layout, rather than a notFoundComponent,
// keeps the shell (sidebar, tab bar, Cmd+K) around the message: `_app` is pathless, so an unknown
// path never matches it and TanStack Router would fall back to the root's bare "Not Found".
export const Route = createFileRoute('/_app/$')({
  staticData: {pageName: 'Not found'},
  component: NotFoundPage,
})
