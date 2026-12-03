import {ConfirmDialog} from '@/components/confirm-dialog'
import {RsvpAddPersonDialog} from '@/components/rsvp/rsvp-add-person-dialog'
import {RsvpEntryEditModal} from '@/components/rsvp/rsvp-entry-edit-modal'
import {RsvpListEditDialog} from '@/components/rsvp/rsvp-list-edit-dialog'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {MultiSelect} from '@/components/ui/multi-select'
import {SearchInput} from '@/components/ui/search-input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {formatDate, formatDateTime, localTimeFromUTC} from '@/lib/date'
import {formatFullName} from '@/lib/format'
import {useLegacyNavigate} from '@/lib/legacy-navigation'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {queryKeys} from '@/lib/query-keys'
import {
  type RsvpEntry,
  type RsvpStatus,
  STATUS_LABELS,
  bulkUpdateRsvpEntries,
  deleteRsvpList,
  updateRsvpEntry,
} from '@/lib/rsvp-api'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {ArrowLeft, Link2, Pencil, Send, Trash2, UserPlus, X} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'

const routeApi = getRouteApi('/_app/rsvp/$id')

const STATUS_OPTIONS: {value: RsvpStatus; label: string}[] = [
  {value: 'yes', label: 'Yes'},
  {value: 'no', label: 'No'},
  {value: 'maybe', label: 'Maybe'},
  {value: 'no_response', label: 'No Response'},
]

export function RsvpDetailPage() {
  const {id} = routeApi.useParams()
  const listId = Number(id)
  const navigate = useNavigate()
  const legacyNavigate = useLegacyNavigate()
  const queryClient = useQueryClient()

  const [search, setSearch] = usePersistedState(`rsvp.detail.${id}.search`, '')
  const [statusFilters, setStatusFilters] = usePersistedState<string[]>(`rsvp.detail.${id}.statusFilters`, [])
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [editingEntry, setEditingEntry] = useState<RsvpEntry | null>(null)
  const [editListOpen, setEditListOpen] = useState(false)
  const [addPersonOpen, setAddPersonOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)

  const {data: list, isLoading} = useQuery({
    ...rsvpQueries.detail(listId),
    enabled: Number.isFinite(listId),
  })

  const filteredEntries = useMemo(() => {
    if (!list) return []
    const q = search.trim().toLowerCase()
    return list.entries.filter((e) => {
      if (statusFilters.length > 0 && !statusFilters.includes(e.status)) return false
      if (!q) return true
      const fullName = `${e.firstName ?? ''} ${e.lastName ?? ''}`.toLowerCase()
      return fullName.includes(q) || (e.phoneDisplay ?? '').includes(q) || (e.note ?? '').toLowerCase().includes(q)
    })
  }, [list, search, statusFilters])

  // Totals for the current filter view. Headcount mirrors the server's people-based counts (blank = 1).
  const filteredTotals = useMemo(() => {
    const byStatus: Record<RsvpStatus, number> = {yes: 0, no: 0, maybe: 0, no_response: 0}
    let headcount = 0
    let notes = 0
    for (const e of filteredEntries) {
      const eff = e.headcount ?? 1
      byStatus[e.status] += eff
      headcount += eff
      if (e.note) notes++
    }
    return {byStatus, headcount, notes}
  }, [filteredEntries])

  const updateEntryMutation = useMutation({
    mutationFn: ({entryId, status}: {entryId: number; status: RsvpStatus}) => updateRsvpEntry(entryId, {status}),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpList(listId)})
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpLists()})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const bulkMutation = useMutation({
    mutationFn: (body: {ids: number[]; status?: RsvpStatus; removeFromList?: boolean}) =>
      bulkUpdateRsvpEntries(body.ids, {status: body.status, removeFromList: body.removeFromList}),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpList(listId)})
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpLists()})
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpNonEntries(listId)})
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpListContext(listId)})
      setSelectedIds(new Set())
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteListMutation = useMutation({
    mutationFn: () => deleteRsvpList(listId),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpLists()})
      toast.success('RSVP list deleted')
      navigate({to: '/rsvp'})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (isLoading) return <PageSpinner />
  if (!list) {
    return (
      <div className="p-6">
        <p className="text-muted-foreground">RSVP list not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate({to: '/rsvp'})}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to RSVPs
        </Button>
      </div>
    )
  }

  const eventDate = list.effectiveDate
  // Standalone fields act as overrides on top of the linked calendar event.
  const eventTime =
    list.standaloneTime ?? (list.calendarEventStartDate ? localTimeFromUTC(list.calendarEventStartDate) : null)
  const eventEndTime =
    list.standaloneEndTime ?? (list.calendarEventEndDate ? localTimeFromUTC(list.calendarEventEndDate) : null)
  const formatHHmm = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    if (Number.isNaN(h) || Number.isNaN(m)) return hhmm
    const period = h >= 12 ? 'PM' : 'AM'
    const hr = ((h + 11) % 12) + 1
    return `${hr}:${String(m).padStart(2, '0')} ${period}`
  }
  const headlineTime = (() => {
    if (list.standaloneDate) {
      try {
        const startStr = list.standaloneTime
          ? formatDateTime(`${list.standaloneDate}T${list.standaloneTime}:00`)
          : formatDate(list.standaloneDate)
        return list.standaloneTime && list.standaloneEndTime
          ? `${startStr} – ${formatHHmm(list.standaloneEndTime)}`
          : startStr
      } catch {
        return null
      }
    }
    if (list.calendarEventUid && list.calendarEventStartDate) {
      try {
        const startStr = formatDateTime(list.calendarEventStartDate)
        return eventEndTime ? `${startStr} – ${formatHHmm(eventEndTime)}` : startStr
      } catch {
        return null
      }
    }
    return null
  })()
  // People-based (each bucket is a sum of effective headcount). Both rates share the Total denominator.
  const responded = list.counts.total - list.counts.no_response
  const responseRate = list.counts.total > 0 ? Math.round((responded / list.counts.total) * 100) : 0
  const attendanceRate = list.counts.total > 0 ? Math.round((list.counts.yes / list.counts.total) * 100) : 0

  // Audience for the Send buttons: row selection wins when there is one, otherwise the
  // current filter view. Both narrow scope from the full list.
  const audienceEntries = selectedIds.size > 0 ? filteredEntries.filter((e) => selectedIds.has(e.id)) : filteredEntries
  const audienceIds = audienceEntries.map((e) => e.personId)
  const audienceCount = audienceIds.length

  const handleSendMessage = () => {
    if (audienceCount === 0) return
    legacyNavigate('/messages/compose', {
      state: {selectedIndividualIds: audienceIds, rsvpListId: list.id},
    })
  }

  const handleSendInvites = () => {
    if (audienceCount === 0) return
    legacyNavigate('/messages/compose', {
      state: {
        selectedIndividualIds: audienceIds,
        rsvpListId: list.id,
        content:
          'Hey {{firstName}}, you can RSVP for the {{eventTitle}} on {{eventDate}} from {{eventStartTime}} to {{eventEndTime}} here: {{rsvpLink}}',
      },
    })
  }

  const copyInviteLink = (entry: RsvpEntry) => {
    if (!entry.publicToken || !list.rsvpPublicUrlBase) return
    const url = `${list.rsvpPublicUrlBase}/r/${entry.publicToken}`
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success('Invite link copied'))
      .catch(() => toast.error('Failed to copy'))
  }

  const allFilteredSelected = filteredEntries.length > 0 && filteredEntries.every((e) => selectedIds.has(e.id))

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        for (const e of filteredEntries) next.delete(e.id)
        return next
      })
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        for (const e of filteredEntries) next.add(e.id)
        return next
      })
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate({to: '/rsvp'})} aria-label="Back to RSVPs">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h2 className="text-2xl font-bold">{list.name}</h2>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={handleSendInvites} disabled={audienceCount === 0}>
            <Send className="h-4 w-4 mr-2" />
            Send Invites ({audienceCount})
          </Button>
          <Button variant="outline" onClick={handleSendMessage} disabled={audienceCount === 0}>
            <Send className="h-4 w-4 mr-2" />
            Send Message ({audienceCount})
          </Button>
          <Button variant="outline" onClick={() => setAddPersonOpen(true)}>
            <UserPlus className="h-4 w-4 mr-2" />
            Add Person
          </Button>
          <Button variant="outline" onClick={() => setEditListOpen(true)}>
            <Pencil className="h-4 w-4 mr-2" />
            Edit
          </Button>
          <Button variant="destructive" onClick={() => setDeleteConfirmOpen(true)}>
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
        </div>
      </div>

      <Card size="sm">
        <CardContent className="space-y-1">
          <div className="text-sm text-muted-foreground">
            {headlineTime ? headlineTime : eventDate ? formatDate(eventDate) : 'No date set'}
            {!headlineTime && eventTime && ` · ${eventTime}`}
            {list.calendarEventLocation && ` · ${list.calendarEventLocation}`}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">Yes:</span> {list.counts.yes}
            </span>
            <span>
              <span className="font-medium text-rose-700 dark:text-rose-400">No:</span> {list.counts.no}
            </span>
            <span>
              <span className="font-medium text-amber-700 dark:text-amber-400">Maybe:</span> {list.counts.maybe}
            </span>
            <span>
              <span className="font-medium text-muted-foreground">No Response:</span> {list.counts.no_response}
            </span>
            <span>
              <span className="font-medium">Total:</span> {list.counts.total}
            </span>
          </div>
          <div className="text-sm">
            <span className="font-medium">Attendance rate:</span> {attendanceRate}% ({list.counts.yes}/
            {list.counts.total})
          </div>
          <div className="text-sm">
            <span className="font-medium">Response rate:</span> {responseRate}% ({responded}/{list.counts.total})
          </div>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
            <SearchInput
              placeholder="Search names or notes..."
              value={search}
              onChange={setSearch}
              containerClassName="sm:max-w-sm"
            />
            <MultiSelect
              value={statusFilters}
              onValueChange={setStatusFilters}
              options={STATUS_OPTIONS.map((o) => ({value: o.value, label: o.label}))}
              allLabel="All Statuses"
              searchable={false}
              className="w-full sm:w-48"
            />
          </div>
        </CardContent>

        {selectedIds.size > 0 && (
          <div className="border-t bg-muted/40 px-4 py-2 flex flex-wrap items-center gap-2 sticky top-0 z-10">
            <span className="text-sm font-medium">{selectedIds.size} selected</span>
            <Select onValueChange={(v) => bulkMutation.mutate({ids: [...selectedIds], status: v as RsvpStatus})}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Set status…" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => setRemoveConfirmOpen(true)}>
              <X className="h-4 w-4 mr-1" />
              Remove
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
              Clear selection
            </Button>
          </div>
        )}

        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox checked={allFilteredSelected} onCheckedChange={toggleSelectAll} />
                </TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="w-44">Status</TableHead>
                <TableHead className="w-24 text-center">Headcount</TableHead>
                <TableHead>Note</TableHead>
                <TableHead className="w-40">Responded</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEntries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    {list.entries.length === 0
                      ? 'This list has no people yet — add some.'
                      : 'No entries match the current filters.'}
                  </TableCell>
                </TableRow>
              )}
              {filteredEntries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.has(entry.id)}
                      onCheckedChange={(checked) => {
                        setSelectedIds((prev) => {
                          const next = new Set(prev)
                          if (checked) next.add(entry.id)
                          else next.delete(entry.id)
                          return next
                        })
                      }}
                    />
                  </TableCell>
                  <TableCell className="font-medium">{formatFullName(entry)}</TableCell>
                  <TableCell>
                    <Select
                      value={entry.status}
                      onValueChange={(v) => updateEntryMutation.mutate({entryId: entry.id, status: v as RsvpStatus})}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {STATUS_LABELS[o.value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-center tabular-nums">{entry.headcount ?? '—'}</TableCell>
                  <TableCell className="max-w-[20rem] text-sm text-muted-foreground">
                    {entry.note ? (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="block truncate cursor-help">{entry.note}</span>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-md whitespace-pre-wrap text-xs">
                            {entry.note}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {entry.respondedAt ? formatDateTime(entry.respondedAt) : '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="p-1 rounded hover:bg-muted cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        onClick={() => copyInviteLink(entry)}
                        disabled={!entry.publicToken || !list.rsvpPublicUrlBase}
                        title={
                          !list.rsvpPublicUrlBase
                            ? 'RSVP_PUBLIC_URL_BASE not configured'
                            : !entry.publicToken
                              ? 'No public token'
                              : 'Copy invite link'
                        }
                      >
                        <Link2 className="h-4 w-4 text-muted-foreground" />
                      </button>
                      <button
                        type="button"
                        className="p-1 rounded hover:bg-muted cursor-pointer"
                        onClick={() => setEditingEntry(entry)}
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            {filteredEntries.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell />
                  <TableCell className="font-medium">
                    {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'}
                  </TableCell>
                  <TableCell className="text-xs whitespace-normal">
                    <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                      <span className="text-emerald-700 dark:text-emerald-400">Y {filteredTotals.byStatus.yes}</span>
                      <span className="text-rose-700 dark:text-rose-400">N {filteredTotals.byStatus.no}</span>
                      <span className="text-amber-700 dark:text-amber-400">M {filteredTotals.byStatus.maybe}</span>
                      <span className="text-muted-foreground">NR {filteredTotals.byStatus.no_response}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center tabular-nums font-medium">{filteredTotals.headcount}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {filteredTotals.notes} with {filteredTotals.notes === 1 ? 'note' : 'notes'}
                  </TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </Card>

      <RsvpListEditDialog open={editListOpen} onOpenChange={setEditListOpen} list={list} />
      <RsvpAddPersonDialog open={addPersonOpen} onOpenChange={setAddPersonOpen} listId={listId} />
      <RsvpEntryEditModal
        open={editingEntry !== null}
        onOpenChange={(o) => {
          if (!o) setEditingEntry(null)
        }}
        entry={editingEntry}
        listId={listId}
      />
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete RSVP list?"
        description={`This will permanently delete "${list.name}" and all of its entries. This cannot be undone.`}
        variant="destructive"
        confirmLabel="Delete"
        loading={deleteListMutation.isPending}
        onConfirm={() => deleteListMutation.mutate()}
      />
      <ConfirmDialog
        open={removeConfirmOpen}
        onOpenChange={setRemoveConfirmOpen}
        title={`Remove ${selectedIds.size} from list?`}
        description="They will be removed from this RSVP list. The people themselves are not deleted."
        variant="destructive"
        confirmLabel="Remove"
        onConfirm={() => {
          bulkMutation.mutate({ids: [...selectedIds], removeFromList: true})
          setRemoveConfirmOpen(false)
        }}
      />
    </div>
  )
}
