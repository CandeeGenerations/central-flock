import {RsvpListCreateDialog} from '@/components/rsvp/rsvp-list-create-dialog'
import {RsvpMergeDialog} from '@/components/rsvp/rsvp-merge-dialog'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {SearchInput} from '@/components/ui/search-input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {formatDate} from '@/lib/date'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {useQuery} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {GitMerge, Plus} from 'lucide-react'
import {useMemo, useState} from 'react'

const routeApi = getRouteApi('/_app/rsvp/')

export function RsvpListPage() {
  const navigate = useNavigate({from: '/rsvp/'})
  const newFromParam = routeApi.useSearch().new === 1
  const [search, setSearch] = usePersistedState('rsvp.search', '')
  const [showPast, setShowPast] = usePersistedState('rsvp.showPast', false)
  const [createOpen, setCreateOpen] = useState(newFromParam)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [mergeOpen, setMergeOpen] = useState(false)

  const {data, isLoading} = useQuery(rsvpQueries.lists(showPast))

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return data || []
    return (data || []).filter((l) => l.name.toLowerCase().includes(q))
  }, [data, search])

  // Prune selection when filters hide previously-selected lists. Sync-during-render
  // pattern (https://react.dev/reference/react/useState#storing-information-from-previous-renders).
  const filteredIdsKey = filtered.map((l) => l.id).join(',')
  const [lastFilteredKey, setLastFilteredKey] = useState(filteredIdsKey)
  if (filteredIdsKey !== lastFilteredKey) {
    setLastFilteredKey(filteredIdsKey)
    if (selectedIds.size > 0) {
      const visible = new Set(filtered.map((l) => l.id))
      let needsPrune = false
      for (const id of selectedIds) if (!visible.has(id)) needsPrune = true
      if (needsPrune) {
        const next = new Set<number>()
        for (const id of selectedIds) if (visible.has(id)) next.add(id)
        setSelectedIds(next)
      }
    }
  }

  const allFilteredSelected = filtered.length > 0 && filtered.every((l) => selectedIds.has(l.id))
  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      if (allFilteredSelected) {
        const next = new Set(prev)
        for (const l of filtered) next.delete(l.id)
        return next
      }
      const next = new Set(prev)
      for (const l of filtered) next.add(l.id)
      return next
    })
  }

  const selectedLists = useMemo(() => (data || []).filter((l) => selectedIds.has(l.id)), [data, selectedIds])

  const column = dataTableColumns<(typeof filtered)[number]>()
  const columns = column.columns([
    column.display({
      id: 'col0',
      header: () => (
        <>
          <Checkbox checked={allFilteredSelected} onCheckedChange={toggleSelectAll} />
        </>
      ),
      meta: {headerClassName: 'w-10', stopRowClick: true},
      cell: ({row}) => {
        const l = row.original
        return (
          <Checkbox
            checked={selectedIds.has(l.id)}
            onCheckedChange={(checked) => {
              setSelectedIds((prev) => {
                const next = new Set(prev)
                if (checked) next.add(l.id)
                else next.delete(l.id)
                return next
              })
            }}
          />
        )
      },
    }),
    column.display({
      id: 'name',
      header: 'Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const l = row.original
        return l.name
      },
    }),
    column.display({
      id: 'eventDate',
      header: 'Event Date',
      meta: {cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
      cell: ({row}) => {
        const l = row.original
        return l.effectiveDate ? formatDate(l.effectiveDate) : '—'
      },
    }),
    column.display({
      id: 'yes',
      header: 'Yes',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums'},
      cell: ({row}) => {
        const l = row.original
        return l.counts.yes
      },
    }),
    column.display({
      id: 'no',
      header: 'No',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums'},
      cell: ({row}) => {
        const l = row.original
        return l.counts.no
      },
    }),
    column.display({
      id: 'maybe',
      header: 'Maybe',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums'},
      cell: ({row}) => {
        const l = row.original
        return l.counts.maybe
      },
    }),
    column.display({
      id: 'noResponse',
      header: 'No Response',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums'},
      cell: ({row}) => {
        const l = row.original
        return l.counts.no_response
      },
    }),
    column.display({
      id: 'attend',
      header: 'Attend %',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums font-medium'},
      cell: ({row}) => {
        const l = row.original
        return <>{l.counts.total > 0 ? Math.round((l.counts.yes / l.counts.total) * 100) : 0}%</>
      },
    }),
    column.display({
      id: 'resp',
      header: 'Resp %',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums'},
      cell: ({row}) => {
        const l = row.original
        return (
          <>{l.counts.total > 0 ? Math.round(((l.counts.total - l.counts.no_response) / l.counts.total) * 100) : 0}%</>
        )
      },
    }),
  ])

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">RSVPs</h2>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New RSVP List
        </Button>
      </div>

      <Card size="sm">
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center flex-wrap">
            <SearchInput
              placeholder="Search lists..."
              value={search}
              onChange={setSearch}
              containerClassName="sm:max-w-sm"
            />
            <Select value={showPast ? 'all' : 'upcoming'} onValueChange={(v) => setShowPast(v === 'all')}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="upcoming">Upcoming</SelectItem>
                <SelectItem value="all">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>

        {selectedIds.size >= 2 && (
          <div className="border-t bg-muted/40 px-4 py-2 flex flex-wrap items-center gap-2 sticky top-0 z-10">
            <span className="text-sm font-medium">{selectedIds.size} lists selected</span>
            <Button size="sm" onClick={() => setMergeOpen(true)}>
              <GitMerge className="h-4 w-4 mr-1" />
              Merge lists…
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
              Clear selection
            </Button>
          </div>
        )}

        {isLoading ? (
          <CardContent>
            <PageSpinner />
          </CardContent>
        ) : (
          <div className="overflow-x-auto border-t">
            <DataTable
              data={filtered}
              columns={columns}
              getRowId={(l) => String(l.id)}
              onRowClick={(l) => navigate({to: '/rsvp/$id', params: {id: String(l.id)}})}
              emptyMessage={
                showPast ? 'No RSVP lists yet.' : 'No active RSVP lists. Start one from the Calendar or a Group.'
              }
            />
          </div>
        )}
      </Card>

      <RsvpListCreateDialog
        open={createOpen}
        onOpenChange={(o) => {
          setCreateOpen(o)
          // Returned so the dialog can wait for the replace before it opens the new list.
          if (!o && newFromParam) return navigate({search: (prev) => ({...prev, new: undefined}), replace: true})
        }}
      />

      <RsvpMergeDialog
        open={mergeOpen}
        onOpenChange={setMergeOpen}
        lists={selectedLists}
        onMerged={(targetId) => {
          setMergeOpen(false)
          setSelectedIds(new Set())
          navigate({to: '/rsvp/$id', params: {id: String(targetId)}})
        }}
      />
    </div>
  )
}
