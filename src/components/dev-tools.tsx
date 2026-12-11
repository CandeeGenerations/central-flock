import {TanStackDevtools} from '@tanstack/react-devtools'
import {formDevtoolsPlugin} from '@tanstack/react-form-devtools'
import {hotkeysDevtoolsPlugin} from '@tanstack/react-hotkeys-devtools'
import {pacerDevtoolsPlugin} from '@tanstack/react-pacer-devtools'
import {ReactQueryDevtoolsPanel} from '@tanstack/react-query-devtools'
import {TanStackRouterDevtoolsPanel} from '@tanstack/react-router-devtools'

// The TanStack Devtools panel: Query, Router, Form, Pacer and Hotkeys in one floating button. Dev builds only:
// src/routes/__root.tsx imports this file lazily behind import.meta.env.DEV, so the production build
// never contains it (docs/conventions/devtools.md).
export default function DevTools() {
  return (
    <TanStackDevtools
      config={{position: 'bottom-right'}}
      plugins={[
        {name: 'TanStack Query', render: <ReactQueryDevtoolsPanel />},
        {name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel />},
        formDevtoolsPlugin(),
        pacerDevtoolsPlugin(),
        hotkeysDevtoolsPlugin(),
      ]}
    />
  )
}
