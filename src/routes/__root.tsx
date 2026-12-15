import {ENV_BAR_KIND, ENV_BAR_TITLE_PREFIX} from '@/components/env-bar'
import type {QueryClient} from '@tanstack/react-query'
import {ClientOnly, HeadContent, Outlet, Scripts, createRootRouteWithContext} from '@tanstack/react-router'
import {type ReactNode, Suspense, lazy} from 'react'

import appCss from '../index.css?url'

// TanStack Devtools in `pnpm dev` only. The production build replaces import.meta.env.DEV with false and
// drops the import, so none of the devtools packages ship (docs/conventions/devtools.md).
const DevTools = import.meta.env.DEV ? lazy(() => import('@/components/dev-tools')) : null

// The document shell, prerendered once at build time (SPA mode). The app itself is the _app layout
// route (src/routes/_app.tsx). The router's context carries the QueryClient (src/router.tsx).
export const Route = createRootRouteWithContext<{queryClient: QueryClient}>()({
  head: () => ({
    meta: [
      {charSet: 'utf-8'},
      // viewport-fit=cover is what makes env(safe-area-inset-*) report real values. iOS 26+ paints a
      // status-bar scrim over the top of a standalone web app, so the mobile header pads itself by
      // the top inset and lets its own background take the scrim.
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover',
      },
      // The theme provider narrows this to 'light' or 'dark' once it resolves the saved theme.
      {name: 'color-scheme', content: 'light dark'},
      {name: 'apple-mobile-web-app-capable', content: 'yes'},
      {name: 'apple-mobile-web-app-title', content: 'Flock'},
      {title: `${ENV_BAR_TITLE_PREFIX}Central Flock`},
    ],
    links: [
      {rel: 'stylesheet', href: appCss},
      {rel: 'icon', type: 'image/x-icon', href: '/favicons/favicon.ico'},
      {rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicons/favicon-32x32.png'},
      {rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicons/favicon-16x16.png'},
      {rel: 'apple-touch-icon', sizes: '180x180', href: '/logos/central-flock-logo.png'},
      // display:'standalone' is load-bearing: the export helper keys off the display-mode media query
      // to pick the iOS share path over a download (docs/adr/0017-export-delivery-and-ios-standalone.md).
      {rel: 'manifest', href: '/manifest.webmanifest'},
    ],
  }),
  component: RootComponent,
})

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
}

function RootDocument({children}: Readonly<{children: ReactNode}>) {
  return (
    // data-env-bar reserves the environment bar's space (index.css) from the first paint.
    <html lang="en" data-env-bar={ENV_BAR_KIND}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        {DevTools && (
          <ClientOnly>
            <Suspense fallback={null}>
              <DevTools />
            </Suspense>
          </ClientOnly>
        )}
        <Scripts />
      </body>
    </html>
  )
}
