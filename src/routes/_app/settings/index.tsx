import {connectionReturnSearch} from '@/lib/connection-return-search'
import {createFileRoute, redirect} from '@tanstack/react-router'

// Settings opens on its first section. A return from a provider's sign-in page that still uses the
// old single-page URL (/settings?connection=…) goes on to Connections with its search kept.
export const Route = createFileRoute('/_app/settings/')({
  staticData: {pageName: 'Settings'},
  validateSearch: connectionReturnSearch,
  beforeLoad: ({search}) => {
    if (search.connection) throw redirect({to: '/settings/connections', search, replace: true})
    throw redirect({to: '/settings/general', replace: true})
  },
})
