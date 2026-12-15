import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/components/ui/dialog'
import {Spinner} from '@/components/ui/spinner'
import {type NavigateHref, useNavigateHref} from '@/lib/navigate-href'
import {buildSearchIndex} from '@/lib/search/fuzzy'
import type {SearchItem} from '@/lib/search/registry'
import {useSearchIndex} from '@/lib/search/use-search-index'
import {cn} from '@/lib/utils'
import {Command} from 'cmdk'
import {CornerDownLeft, Search} from 'lucide-react'
import {memo, useCallback, useEffect, useMemo, useRef, useState, useTransition} from 'react'

const MAX_EMPTY_RESULTS_PER_GROUP = 6
const MAX_SEARCH_RESULTS = 25

// Groups shown on the empty palette (no query). Typing searches everything.
const EMPTY_STATE_GROUPS = new Set(['Navigation', 'Create', 'Commands', 'Recent'])

const GROUP_ORDER = [
  'Recent',
  'Navigation',
  'Create',
  'Commands',
  'People',
  'Groups',
  'Devotions',
  'Passages',
  'Gwendolyn Devotions',
  'Messages',
  'Drafts',
  'Templates',
  'Quotes',
  'Sermons',
  'Hymns',
  'Schedules',
  'Attendance',
  'Fill America',
  'Calendar',
]

const PREFIX_TO_GROUP: Record<string, string> = {
  fa: 'Fill America',
  fill: 'Fill America',
  campaign: 'Fill America',
  campaigns: 'Fill America',
  nav: 'Navigation',
  go: 'Navigation',
  new: 'Create',
  create: 'Create',
  cmd: 'Commands',
  command: 'Commands',
  recent: 'Recent',
  recents: 'Recent',
  p: 'People',
  person: 'People',
  people: 'People',
  g: 'Groups',
  group: 'Groups',
  groups: 'Groups',
  d: 'Devotions',
  devo: 'Devotions',
  devos: 'Devotions',
  devotion: 'Devotions',
  devotions: 'Devotions',
  passage: 'Passages',
  passages: 'Passages',
  pool: 'Passages',
  gwen: 'Gwendolyn Devotions',
  gwendolyn: 'Gwendolyn Devotions',
  m: 'Messages',
  msg: 'Messages',
  message: 'Messages',
  messages: 'Messages',
  draft: 'Drafts',
  drafts: 'Drafts',
  t: 'Templates',
  tmpl: 'Templates',
  template: 'Templates',
  templates: 'Templates',
  q: 'Quotes',
  quote: 'Quotes',
  quotes: 'Quotes',
  h: 'Hymns',
  hymn: 'Hymns',
  hymns: 'Hymns',
  nursery: 'Schedules',
  schedule: 'Schedules',
  schedules: 'Schedules',
  'special-music': 'Schedules',
  specialmusic: 'Schedules',
  'fair-booth': 'Schedules',
  fairbooth: 'Schedules',
  cal: 'Calendar',
  calendar: 'Calendar',
  rsvp: 'Calendar',
  rsvps: 'Calendar',
  attendance: 'Attendance',
  service: 'Attendance',
  'service-time': 'Attendance',
  servicetimes: 'Attendance',
  stats: 'Attendance',
  recorder: 'Attendance',
  recorders: 'Attendance',
}

function parsePrefix(query: string): {group: string | null; rest: string} {
  const m = query.match(/^([a-zA-Z]+):\s*(.*)$/)
  if (!m) return {group: null, rest: query}
  const group = PREFIX_TO_GROUP[m[1].toLowerCase()] ?? null
  if (!group) return {group: null, rest: query}
  return {group, rest: m[2]}
}

function sortGroups(groups: string[]): string[] {
  return [...groups].sort((a, b) => {
    const ai = GROUP_ORDER.indexOf(a)
    const bi = GROUP_ORDER.indexOf(b)
    if (ai === -1 && bi === -1) return a.localeCompare(b)
    if (ai === -1) return 1
    if (bi === -1) return -1
    return ai - bi
  })
}

function groupBy(items: SearchItem[]): Map<string, SearchItem[]> {
  const map = new Map<string, SearchItem[]>()
  for (const item of items) {
    const bucket = map.get(item.group) ?? []
    bucket.push(item)
    map.set(item.group, bucket)
  }
  return map
}

export function CommandPalette({open, onOpenChange}: {open: boolean; onOpenChange: (v: boolean) => void}) {
  const navigate = useNavigateHref()
  const inputRef = useRef<HTMLInputElement>(null)
  const {items, itemsByGroup, isLoading} = useSearchIndex(open)

  const index = useMemo(() => buildSearchIndex(items), [items])

  // rawQuery updates synchronously (keeps the input responsive); query is
  // written in a transition so React can keep typing fluid while the heavier
  // search + list re-render happens in the background.
  const [rawQuery, setRawQuery] = useState('')
  const [query, setQuery] = useState('')
  const [, startTransition] = useTransition()
  const onQueryChange = useCallback((value: string) => {
    setRawQuery(value)
    startTransition(() => setQuery(value))
  }, [])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0)
  }, [open])

  const onOpenChangeRef = useRef(onOpenChange)
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange
  }, [onOpenChange])

  const handleOpenChange = useCallback((v: boolean) => {
    if (!v) {
      setRawQuery('')
      setQuery('')
    }
    onOpenChangeRef.current(v)
  }, [])

  const close = useCallback(() => handleOpenChange(false), [handleOpenChange])

  const visible = useMemo(() => {
    const {group: filterGroup, rest} = parsePrefix(query.trim())
    const effective = rest.trim()

    if (!effective) {
      if (filterGroup) {
        const list = itemsByGroup.get(filterGroup) ?? []
        return new Map([[filterGroup, list]])
      }
      const trimmedGroups = new Map<string, SearchItem[]>()
      for (const [g, list] of itemsByGroup) {
        if (!EMPTY_STATE_GROUPS.has(g)) continue
        trimmedGroups.set(g, list.slice(0, MAX_EMPTY_RESULTS_PER_GROUP))
      }
      return trimmedGroups
    }

    const searchLimit = filterGroup ? MAX_SEARCH_RESULTS * 4 : MAX_SEARCH_RESULTS
    let matched = index.search(effective, searchLimit)
    // De-dupe: drop an entity result already surfaced as a Recent.
    const recentPaths = new Set(
      (itemsByGroup.get('Recent') ?? []).map((i) => i.navPath).filter((p): p is string => !!p),
    )
    matched = matched.filter((i) => i.group === 'Recent' || !i.navPath || !recentPaths.has(i.navPath))
    if (filterGroup) matched = matched.filter((i) => i.group === filterGroup).slice(0, MAX_SEARCH_RESULTS)
    return groupBy(matched)
  }, [index, itemsByGroup, query])

  const orderedGroups = useMemo(() => sortGroups([...visible.keys()]), [visible])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="p-0 gap-0 overflow-hidden sm:rounded-2xl"
        style={{maxWidth: 'min(720px, 90vw)'}}
      >
        <DialogTitle className="sr-only">Global Search</DialogTitle>
        <DialogDescription className="sr-only">
          Search people, groups, devotions, and jump to any page or action.
        </DialogDescription>
        <Command
          shouldFilter={false}
          loop
          className="flex flex-col min-w-0 h-[calc(100dvh-var(--env-bar-h))] sm:h-auto sm:max-h-[85vh]"
        >
          <div className="flex items-center gap-3 border-b px-4 py-3 shrink-0">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <Command.Input
              ref={inputRef}
              value={rawQuery}
              onValueChange={onQueryChange}
              placeholder="Search people, devotions, schedules, or type a command…"
              className="flex-1 bg-transparent outline-none placeholder:text-muted-foreground text-sm"
            />
            {isLoading && <Spinner size="sm" className="h-3.5 w-3.5" />}
          </div>

          <Command.List className="flex-1 min-w-0 overflow-y-auto px-4 py-2">
            <Command.Empty className="py-10 text-center text-sm text-muted-foreground">
              {isLoading ? 'Loading…' : 'No results.'}
            </Command.Empty>

            {orderedGroups.map((group) => {
              const list = visible.get(group) ?? []
              if (list.length === 0) return null
              return (
                <Command.Group
                  key={group}
                  heading={group}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
                >
                  {list.map((item) => (
                    <PaletteItem key={item.id} item={item} navigate={navigate} close={close} />
                  ))}
                </Command.Group>
              )
            })}
          </Command.List>

          <PaletteFooter />
        </Command>
      </DialogContent>
    </Dialog>
  )
}

const PaletteItem = memo(function PaletteItem({
  item,
  navigate,
  close,
}: {
  item: SearchItem
  navigate: NavigateHref
  close: () => void
}) {
  const Icon = item.icon
  const handleSelect = useCallback(() => item.action({navigate, close}), [item, navigate, close])
  return (
    <Command.Item
      value={`${item.group} ${item.label} ${item.keywords.join(' ')} ${item.id}`}
      onSelect={handleSelect}
      className={cn(
        'flex items-center gap-3 rounded-md px-2 py-2 text-sm cursor-pointer select-none',
        'data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground',
        'aria-disabled:opacity-50 aria-disabled:pointer-events-none',
      )}
    >
      {Icon ? <Icon className="h-4 w-4 text-muted-foreground shrink-0" /> : <span className="h-4 w-4 shrink-0" />}
      <div className="min-w-0 flex-1">
        <div className="truncate">{item.label}</div>
        {item.subtitle && <div className="truncate text-xs text-muted-foreground">{item.subtitle}</div>}
      </div>
    </Command.Item>
  )
})

function PaletteFooter() {
  return (
    <div className="border-t px-4 py-2 flex items-center gap-4 text-[11px] text-muted-foreground shrink-0">
      <span className="flex items-center gap-1">
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd>
        <span>navigate</span>
      </span>
      <span className="flex items-center gap-1">
        <Kbd>
          <CornerDownLeft className="h-3 w-3" />
        </Kbd>
        <span>open</span>
      </span>
      <span className="flex items-center gap-1">
        <Kbd>esc</Kbd>
        <span>close</span>
      </span>
    </div>
  )
}

function Kbd({children}: {children: React.ReactNode}) {
  return (
    <kbd className="inline-flex items-center justify-center rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium">
      {children}
    </kbd>
  )
}
