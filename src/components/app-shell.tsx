import {CollapsibleNavGroup, NavPopoverProvider} from '@/components/collapsible-nav-group'
import {CommandPaletteProvider} from '@/components/command-palette-provider'
import {HotkeyLabel} from '@/components/hotkey-label'
import {Sheet, SheetContent, SheetTitle, SheetTrigger} from '@/components/ui/sheet'
import {Toaster} from '@/components/ui/sonner'
import {Spinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {useCommandPalette} from '@/hooks/use-command-palette'
import {usePagePin} from '@/hooks/use-page-pin'
import {usePrayerRequest} from '@/hooks/use-prayer-request'
import {useRouteVisitLogger} from '@/hooks/use-route-visit-logger'
import {useSidebarCollapsed} from '@/hooks/use-sidebar-collapsed'
import {logout} from '@/lib/api'
import {appVersionInfo} from '@/lib/app-version'
import {findActiveGroup, isChildActive, navGroups} from '@/lib/nav-config'
import {type AppPath, useNavigateHref} from '@/lib/navigate-href'
import {usePageName} from '@/lib/page-name'
import {authQueries} from '@/lib/queries/auth'
import {queryKeys} from '@/lib/query-keys'
import {useTheme} from '@/lib/theme-context'
import {cn} from '@/lib/utils'
import {LoginPage} from '@/pages/login-page'
import {useHotkey} from '@tanstack/react-hotkeys'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, type LinkProps, useLocation, useNavigate} from '@tanstack/react-router'
import {
  HandHeart,
  Home,
  LogOut,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react'
import {Fragment, type ReactNode, useState} from 'react'

// The app's shell: the login gate, the sidebar, the top bar, the mobile tab bar and FAB, and the
// Cmd+K palette. The _app layout route (src/routes/_app.tsx) renders it around every page.

export function AuthGate({children}: {children: ReactNode}) {
  const {data, isLoading} = useQuery(authQueries.status())

  if (isLoading) {
    return (
      <div className="flex h-[calc(100dvh-var(--env-bar-h))] items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (data?.authRequired && !data?.authenticated) {
    return <LoginPage />
  }

  return <AppLayout>{children}</AppLayout>
}

function SidebarNav({onNavClick, collapsed}: {onNavClick?: () => void; collapsed?: boolean}) {
  return (
    <NavPopoverProvider>
      <nav
        className={cn(
          'flex-1 space-y-1 overflow-y-auto overflow-x-hidden',
          collapsed ? 'p-2 flex flex-col items-center' : 'p-3 md:p-2',
        )}
      >
        {navGroups.map((group) => (
          <CollapsibleNavGroup key={group.id} group={group} onNavClick={onNavClick} collapsed={collapsed} />
        ))}
      </nav>
    </NavPopoverProvider>
  )
}

function SidebarFooter({onNavClick, collapsed}: {onNavClick?: () => void; collapsed?: boolean}) {
  const {data: authStatus} = useQuery(authQueries.status())
  const qc = useQueryClient()
  const {isDark, toggleDark} = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const settingsActive = location.pathname === '/settings' || location.pathname.startsWith('/settings/')

  const goToSettings = () => {
    navigate({to: '/settings'})
    onNavClick?.()
  }

  if (collapsed) {
    const iconBtnBase = 'flex items-center justify-center h-10 w-10 mx-auto rounded-md transition-colors cursor-pointer'
    return (
      <div className="p-2 border-t border-sidebar-border space-y-1 shrink-0 flex flex-col items-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={goToSettings}
              className={cn(
                iconBtnBase,
                settingsActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground border border-border shadow-sm dark:border-transparent dark:shadow-none'
                  : 'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
              )}
            >
              <Settings className="h-5 w-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Settings</TooltipContent>
        </Tooltip>
        <PrayerRequestButton
          tooltip
          className={cn(
            iconBtnBase,
            'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
          )}
          iconClassName="h-5 w-5"
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={toggleDark}
              className={cn(
                iconBtnBase,
                'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
              )}
            >
              {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{isDark ? 'Light Mode' : 'Dark Mode'}</TooltipContent>
        </Tooltip>
        {authStatus?.authRequired && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={async () => {
                  await logout()
                  qc.invalidateQueries({queryKey: queryKeys.authStatus})
                  onNavClick?.()
                }}
                className={cn(
                  iconBtnBase,
                  'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
                )}
              >
                <LogOut className="h-5 w-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Logout</TooltipContent>
          </Tooltip>
        )}
        <AppVersion collapsed />
      </div>
    )
  }

  return (
    <div className="p-3 border-t border-sidebar-border space-y-1 shrink-0">
      <button
        type="button"
        onClick={goToSettings}
        className={cn(
          'flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm w-full transition-colors cursor-pointer',
          settingsActive
            ? 'bg-sidebar-accent text-sidebar-accent-foreground border border-border shadow-sm dark:border-transparent dark:shadow-none'
            : 'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
        )}
      >
        <Settings className="h-5 w-5 md:h-4 md:w-4" />
        <span className="flex-1 text-left">Settings</span>
        <kbd className="text-[10px] font-mono text-sidebar-foreground/50 hidden md:inline">
          <HotkeyLabel hotkey="Mod+," />
        </kbd>
      </button>
      <PrayerRequestButton
        className="flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none w-full transition-colors cursor-pointer"
        iconClassName="h-5 w-5 md:h-4 md:w-4"
        label="Prayer Request"
        onNavigate={onNavClick}
      />
      <button
        onClick={toggleDark}
        className="flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none w-full transition-colors cursor-pointer"
      >
        {isDark ? <Sun className="h-5 w-5 md:h-4 md:w-4" /> : <Moon className="h-5 w-5 md:h-4 md:w-4" />}
        <span className="flex-1 text-left">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        <kbd className="text-[10px] font-mono text-sidebar-foreground/50 hidden md:inline">
          <HotkeyLabel hotkey="Mod+D" />
        </kbd>
      </button>
      {authStatus?.authRequired && (
        <button
          onClick={async () => {
            await logout()
            qc.invalidateQueries({queryKey: queryKeys.authStatus})
            onNavClick?.()
          }}
          className="flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none w-full transition-colors cursor-pointer"
        >
          <LogOut className="h-5 w-5 md:h-4 md:w-4" />
          <span className="flex-1 text-left">Logout</span>
        </button>
      )}
      <AppVersion />
    </div>
  )
}

// The version at the foot of the sidebar, linking to its GitHub Release, or in a PR environment to
// its commit (src/lib/app-version.ts). Collapsed, it shows only the version; the tooltip names the commit.
function AppVersion({collapsed}: {collapsed?: boolean}) {
  const info = appVersionInfo()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={info.href}
          target="_blank"
          rel="noreferrer"
          aria-label={info.title}
          className={cn(
            'block truncate text-center font-mono text-[10px] text-sidebar-foreground/50 transition-colors',
            'hover:text-sidebar-foreground hover:underline',
            collapsed ? 'w-full pt-1' : 'px-3 pt-1',
          )}
        >
          {collapsed ? info.label.split(' ')[0] : info.label}
        </a>
      </TooltipTrigger>
      <TooltipContent side={collapsed ? 'right' : 'top'}>{info.title}</TooltipContent>
    </Tooltip>
  )
}

const fabActions: Record<string, {label: string; to: string}> = {
  '/dashboard': {label: 'Compose', to: '/messages/compose'},
  '/people': {label: 'Add Person', to: '/people?add=1'},
  '/groups': {label: 'Create Group', to: '/groups?add=1'},
  '/messages': {label: 'Compose', to: '/messages/compose'},
  '/templates': {label: 'New Template', to: '/templates/new'},
}

// The Prayer Request shortcut, on every page: an urgent need should take one press. Hidden
// until Settings points at a live group and template. See plans/prayer-request.md.
function PrayerRequestButton({
  className,
  iconClassName,
  tooltip,
  label,
  onNavigate,
}: {
  className?: string
  iconClassName?: string
  tooltip?: boolean
  /** Called after it navigates, so a sheet it sits in (More) can close. */
  onNavigate?: () => void
  /** Rendered beside the icon in the expanded sidebar, where every row is icon + text. */
  label?: string
}) {
  const {ready, href} = usePrayerRequest()
  const navigateHref = useNavigateHref()
  if (!ready) return null
  const button = (
    <button
      type="button"
      onClick={() => {
        navigateHref(href)
        onNavigate?.()
      }}
      aria-label="Prayer Request"
      className={className}
    >
      <HandHeart className={iconClassName} />
      {label && <span className="flex-1 text-left">{label}</span>}
    </button>
  )
  // The tooltip is wrapped here rather than at the call site: TooltipTrigger asChild cannot
  // take the null this renders when the shortcut is not configured.
  if (!tooltip) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">Prayer Request</TooltipContent>
    </Tooltip>
  )
}

function MobileSearchButton() {
  const {setOpen} = useCommandPalette()
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Open search"
      className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    >
      <Search className="h-5 w-5" />
    </button>
  )
}

// The bar above every page, on the phone and the computer: the page's name (CONTEXT.md → Pin; the route's
// pageName, or the record it shows), its pin toggle and search. On the phone it also carries Prayer Request, which the
// computer has in the sidebar. The page's own title row and buttons stay below it.
function TopBar() {
  const {name, crumbs} = usePageName()
  const {setOpen} = useCommandPalette()
  return (
    <>
      {/* Phone. A 3-column grid, not absolutely positioned side buttons: the top padding carries
          the status-bar inset, and `top-1/2` would centre the icons against that padding
          instead of against the title. Fixed side columns keep the title centred whether or
          not the Prayer Request button is showing. */}
      <header className="md:hidden grid grid-cols-[4.5rem_1fr_4.5rem] items-center gap-2 border-b px-4 pb-3 pt-[calc(max(0.75rem,var(--safe-top))+1.25rem)] bg-background shrink-0">
        <div className="flex items-center justify-start">
          <PrayerRequestButton
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            iconClassName="h-5 w-5"
          />
        </div>
        <p className="truncate text-center text-base font-semibold">{name}</p>
        <div className="flex items-center justify-end gap-1">
          <PinButton className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground" />
          <MobileSearchButton />
        </div>
      </header>
      {/* Computer */}
      <header className="hidden md:flex h-(--shell-header-h) items-center gap-3 border-b px-6 bg-background shrink-0">
        {/* Not an h1: the page's own title row keeps that. */}
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1 truncate text-sm">
          {crumbs.map((crumb, i) => (
            <Fragment key={`${i}-${crumb.label}`}>
              {i > 0 && <span className="text-muted-foreground"> / </span>}
              {crumb.href ? (
                // A path built from the URL, not a typed route (docs/conventions/routes.md).
                <Link to={crumb.href as LinkProps['to']} className="text-muted-foreground hover:text-foreground">
                  {crumb.label}
                </Link>
              ) : i === crumbs.length - 1 ? (
                <span className="font-semibold" aria-current="page">
                  {crumb.label}
                </span>
              ) : (
                <span className="text-muted-foreground">{crumb.label}</span>
              )}
            </Fragment>
          ))}
        </nav>
        <PinButton
          withTooltip
          className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
        />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-8 w-56 shrink-0 items-center gap-2 rounded-md border bg-field px-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors lg:w-80"
        >
          <Search className="h-4 w-4" />
          <span className="flex-1 text-left">Search</span>
          <kbd className="rounded border bg-muted px-1.5 text-[11px] font-medium">
            <HotkeyLabel hotkey="Mod+K" />
          </kbd>
        </button>
      </header>
    </>
  )
}

// Pins or unpins the page you're on (CONTEXT.md → Pin). Hidden on Home and the not-found page.
function PinButton({className, withTooltip}: {className: string; withTooltip?: boolean}) {
  const {canPin, pinned, toggle} = usePagePin()
  if (!canPin) return null
  const label = pinned ? 'Unpin from Home' : 'Pin to Home'
  const button = (
    <button type="button" onClick={toggle} aria-label={label} aria-pressed={pinned} className={className}>
      {/* Filled when pinned, the way a toggle shows it is on. */}
      <Pin className={cn('h-[18px] w-[18px]', pinned && 'fill-current text-primary')} />
    </button>
  )
  if (!withTooltip) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

function MobileFab() {
  const pathname = useLocation({select: (l) => l.pathname})
  const navigateHref = useNavigateHref()
  const action = fabActions[pathname]
  if (!action) return null

  return (
    <button
      onClick={() => navigateHref(action.to)}
      aria-label={action.label}
      className="fixed right-5 bottom-28 z-50 md:hidden flex items-center justify-center h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg active:scale-95 transition-transform"
    >
      <Plus className="h-7 w-7" />
    </button>
  )
}

// See docs/adr/0008-mobile-nav-tabs-and-more-sheet.md.
const MOBILE_PRIMARY_TAB_LIMIT = 4

function BottomTabBar() {
  const location = useLocation()
  const activeGroup = findActiveGroup(location.pathname)
  const isHome = location.pathname === '/'
  const [moreOpen, setMoreOpen] = useState(false)

  const tabs: {to: AppPath; label: string; icon: typeof Home}[] = activeGroup
    ? activeGroup.children.slice(0, MOBILE_PRIMARY_TAB_LIMIT).map((c) => ({to: c.to, label: c.label, icon: c.icon}))
    : navGroups.slice(0, MOBILE_PRIMARY_TAB_LIMIT).map((g) => ({to: g.children[0].to, label: g.label, icon: g.icon}))

  const siblings = tabs.map((t) => ({to: t.to}))
  const anyTabActive = tabs.some((t) => isChildActive(t.to, location.pathname, siblings))
  const moreActive = !isHome && !anyTabActive

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-sidebar text-sidebar-foreground border-t">
      <div className="flex items-center justify-around px-3 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <Link to="/" className={tabClass(isHome)}>
          <Home className="h-5 w-5" />
          <span>Home</span>
        </Link>
        {tabs.map(({to, label, icon: Icon}) => {
          const active = isChildActive(to, location.pathname, siblings)
          return (
            <Link key={to} to={to} className={tabClass(active)}>
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </Link>
          )
        })}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger className={tabClass(moreActive)}>
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="flex max-h-[85vh] flex-col p-4 pb-[calc(env(safe-area-inset-bottom)+2rem)]"
          >
            <SheetTitle className="px-1 pb-2">Navigation</SheetTitle>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <NavPopoverProvider>
                <div className="space-y-1">
                  {navGroups.map((group) => (
                    <CollapsibleNavGroup key={group.id} group={group} onNavClick={() => setMoreOpen(false)} />
                  ))}
                </div>
              </NavPopoverProvider>
            </div>
            {/* The desktop sidebar's footer (Settings, Prayer Request, theme, Logout), pinned below the
                scrolling tree: More is the sidebar (ADR 0008), and the bar has no room for a Settings tab. */}
            <div className="-mx-4 shrink-0">
              <SidebarFooter onNavClick={() => setMoreOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  )
}

function tabClass(active: boolean) {
  return cn(
    'flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-[11px] font-medium transition-colors min-w-[3.5rem]',
    active ? 'text-sidebar-accent-foreground bg-sidebar-accent' : 'text-sidebar-foreground/60',
  )
}

function AppLayout({children}: {children: ReactNode}) {
  const {toggleDark} = useTheme()
  const navigate = useNavigate()
  // App-wide shortcuts (docs/conventions/hotkeys.md). They fire in text fields too, as Mod chords do by default.
  useHotkey('Mod+D', toggleDark, {requireReset: true, meta: {name: 'Toggle dark mode'}})
  useHotkey('Mod+,', () => navigate({to: '/settings'}), {meta: {name: 'Open Settings'}})
  // The Compose and Add Person buttons have advertised these since before the hotkeys move, but nothing
  // handled them, so the browser's own Downloads (⌘J) and Print (⌘P) ran instead.
  useHotkey('Mod+J', () => navigate({to: '/messages/compose'}), {meta: {name: 'Compose a message'}})
  useHotkey('Mod+P', () => navigate({to: '/people', search: {add: 1}}), {meta: {name: 'Add a person'}})
  const [collapsed, setCollapsed] = useSidebarCollapsed()

  return (
    <CommandPaletteProvider>
      <AppLayoutInner collapsed={collapsed} setCollapsed={setCollapsed}>
        {children}
      </AppLayoutInner>
    </CommandPaletteProvider>
  )
}

function AppLayoutInner({
  collapsed,
  setCollapsed,
  children,
}: {
  collapsed: boolean
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>
  children: ReactNode
}) {
  useRouteVisitLogger()
  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex h-[calc(100dvh-var(--env-bar-h))] overflow-hidden">
        {/* Desktop Sidebar */}
        <aside
          className={cn(
            'border-r border-sidebar-border bg-sidebar text-sidebar-foreground hidden md:flex flex-col shrink-0 overflow-hidden transition-[width] duration-200',
            collapsed ? 'w-14' : 'w-56',
          )}
        >
          <div
            className={cn(
              'flex h-(--shell-header-h) shrink-0 items-center border-b border-sidebar-border',
              collapsed ? 'justify-center px-2' : 'gap-2 px-4',
            )}
          >
            {!collapsed && (
              <Link to="/" className="flex-1 min-w-0">
                <img src="/logos/default-monochrome.svg" alt="Central Flock" className="h-6 dark:hidden" />
                <img src="/logos/default-monochrome-white.svg" alt="Central Flock" className="h-6 hidden dark:block" />
              </Link>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setCollapsed((v) => !v)}
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  className="flex items-center justify-center h-8 w-8 rounded-md text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors cursor-pointer shrink-0"
                >
                  {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</TooltipContent>
            </Tooltip>
          </div>
          <SidebarNav collapsed={collapsed} />
          <SidebarFooter collapsed={collapsed} />
        </aside>

        <div className="flex-1 flex flex-col overflow-hidden">
          <TopBar />

          {/* Main content: the matched route. When adding/removing routes, keep the Cmd+K command
              palette in sync: sidebar routes derive from src/lib/nav-config.ts; non-sidebar routes
              need an explicit entry in src/lib/search/actions.ts. See CLAUDE.md → Key Patterns. */}
          <main className="flex-1 overflow-auto overscroll-none pb-48 md:pb-8">{children}</main>
        </div>

        {/* Mobile FAB + bottom tab bar */}
        <MobileFab />
        <BottomTabBar />

        <Toaster />
      </div>
    </TooltipProvider>
  )
}
