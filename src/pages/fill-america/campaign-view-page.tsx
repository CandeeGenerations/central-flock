import {useAppForm} from '@/components/form/app-form'
import {PageHeader} from '@/components/page-header'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {SearchInput} from '@/components/ui/search-input'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {PageSpinner} from '@/components/ui/spinner'
import {
  type CampaignDetail,
  type RosterEntry,
  changeRosterHousehold,
  createHousehold,
  removeRosterEntry,
  saveDoorHangers,
  saveRosterEntry,
  saveTracts,
  updateCampaign,
} from '@/lib/fill-america-api'
import {SEASON_LABELS, seasonalPredecessors, weekLabel} from '@/lib/fill-america-core'
import {isEnterKey} from '@/lib/keyboard'
import {fillAmericaQueries, invalidateFillAmericaTotals} from '@/lib/queries/fill-america'
import {queryKeys} from '@/lib/query-keys'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {BellRing, Eraser, Megaphone, Plus, Send, Trash2} from 'lucide-react'
import {useMemo, useState} from 'react'
import {Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'
import {toast} from 'sonner'
import {z} from 'zod'

import {SendResultsDialog} from './send-results-dialog'
import {TextNonReportersDialog} from './text-non-reporters-dialog'

const routeApi = getRouteApi('/_app/fill-america/$id')

export function FillAmericaCampaignViewPage() {
  const navigate = useNavigate()
  const {id} = routeApi.useParams()
  const qc = useQueryClient()
  const [sendOpen, setSendOpen] = useState(false)
  const [remindOpen, setRemindOpen] = useState(false)

  const {data, isLoading} = useQuery(fillAmericaQueries.campaign(id))

  // Every write changes something derived — participants, tracts, totals — so
  // the whole campaign is refetched rather than patched in place, along with the
  // list and the dashboard's charts and leaderboards built from the same numbers.
  const invalidate = () => invalidateFillAmericaTotals(qc)
  const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Save failed')

  const hangers = useMutation({
    mutationFn: (v: {weekNo: number; doorHangers: number | null}) =>
      saveDoorHangers(Number(id), v.weekNo, v.doorHangers),
    onSuccess: invalidate,
    onError,
  })
  const tracts = useMutation({
    mutationFn: (v: {householdId: number; weekNo: number; tracts: number | null}) =>
      saveTracts(Number(id), v.householdId, v.weekNo, v.tracts),
    onSuccess: invalidate,
    onError,
  })
  const entry = useMutation({
    mutationFn: (v: {householdId: number; size: number; goal: number | null}) =>
      saveRosterEntry(Number(id), v.householdId, {size: v.size, goal: v.goal}),
    onSuccess: invalidate,
    onError,
  })
  const removeEntry = useMutation({
    mutationFn: (householdId: number) => removeRosterEntry(Number(id), householdId),
    onSuccess: invalidate,
    onError,
  })
  const doorHangerGoal = useMutation({
    mutationFn: (v: number | null) => updateCampaign(Number(id), {doorHangerGoal: v}),
    onSuccess: invalidate,
    onError,
  })
  const repoint = useMutation({
    mutationFn: (v: {fromHouseholdId: number; householdId: number}) =>
      changeRosterHousehold(Number(id), v.fromHouseholdId, v.householdId),
    onSuccess: invalidate,
    onError,
  })

  if (isLoading || !data) return <PageSpinner />
  const {campaign, weeks, roster, totals} = data

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <Megaphone className="h-6 w-6 shrink-0" />
            {campaign.title}
          </span>
        }
        onBack={() => navigate({to: '/fill-america'})}
        backLabel="Back to campaigns"
        badges={<Badge variant="secondary">{SEASON_LABELS[campaign.season]}</Badge>}
        secondary={[
          {label: 'Text Non-Reporters', icon: BellRing, onClick: () => setRemindOpen(true)},
          {label: 'Send Results', icon: Send, onClick: () => setSendOpen(true)},
        ]}
        actions={
          <>
            <Label htmlFor="fa-hanger-goal" className="text-muted-foreground text-sm">
              Door hanger goal
            </Label>
            <NumberCell
              value={campaign.doorHangerGoal}
              className="w-24"
              onCommit={(v) => doorHangerGoal.mutate(v)}
              inputId="fa-hanger-goal"
            />
            {campaign.doorHangerGoal ? (
              <span className="text-muted-foreground text-sm tabular-nums">
                {Math.round((totals.doorHangers / campaign.doorHangerGoal) * 100)}% &middot;{' '}
                {totals.doorHangers.toLocaleString()} of {campaign.doorHangerGoal.toLocaleString()}
              </span>
            ) : null}
          </>
        }
      />

      <SeasonalComparison campaignId={campaign.id} totals={totals} />

      <WeekChartCard weeks={weeks} />

      <WeeksCard
        weeks={weeks}
        totals={totals}
        onSaveHangers={(weekNo, doorHangers) => hangers.mutate({weekNo, doorHangers})}
      />

      <RosterCard
        campaignId={Number(id)}
        weeks={weeks}
        roster={roster}
        totals={totals}
        onSaveTracts={(householdId, weekNo, v) => tracts.mutate({householdId, weekNo, tracts: v})}
        onSaveEntry={(householdId, size, goal) => entry.mutate({householdId, size, goal})}
        onRemove={(householdId) => removeEntry.mutate(householdId)}
        onRepoint={(fromHouseholdId, householdId) => repoint.mutate({fromHouseholdId, householdId})}
      />

      <TopEffortsCard roster={roster} weeks={weeks} />

      {sendOpen && <SendResultsDialog totals={totals} onClose={() => setSendOpen(false)} />}
      {remindOpen && (
        <TextNonReportersDialog campaignId={campaign.id} weeks={weeks} onClose={() => setRemindOpen(false)} />
      )}
    </div>
  )
}

const weekColumn = dataTableColumns<CampaignDetail['weeks'][number]>()

function WeeksCard({
  weeks,
  totals,
  onSaveHangers,
}: {
  weeks: CampaignDetail['weeks']
  totals: CampaignDetail['totals']
  onSaveHangers: (weekNo: number, v: number | null) => void
}) {
  const weekColumns = weekColumn.columns([
    weekColumn.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'font-medium whitespace-nowrap'},
      footer: () => 'Total',
      cell: ({row}) => weekLabel(row.original.weekDate),
    }),
    weekColumn.display({
      id: 'participants',
      header: 'Unique Participants',
      meta: {
        headerClassName: 'text-right',
        cellClassName: 'text-muted-foreground text-right tabular-nums',
        footerClassName: 'text-right tabular-nums',
      },
      footer: () => totals.uniqueParticipants.toLocaleString(),
      cell: ({row}) => row.original.uniqueParticipants.toLocaleString(),
    }),
    weekColumn.display({
      id: 'tracts',
      header: 'Tracts',
      meta: {
        headerClassName: 'text-right',
        cellClassName: 'text-muted-foreground text-right tabular-nums',
        footerClassName: 'text-right tabular-nums',
      },
      footer: () => totals.tracts.toLocaleString(),
      cell: ({row}) => row.original.tracts.toLocaleString(),
    }),
    weekColumn.display({
      id: 'doorHangers',
      header: 'Door Hangers',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right', footerClassName: 'text-right tabular-nums'},
      footer: () => totals.doorHangers.toLocaleString(),
      cell: ({row}) => (
        <NumberCell
          value={row.original.doorHangers}
          className="ml-auto w-20"
          onCommit={(v) => onSaveHangers(row.original.weekNo, v)}
        />
      ),
    }),
  ])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Weeks</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <DataTable data={weeks} columns={weekColumns} getRowId={(w) => String(w.id)} />
        </div>
        <p className="text-muted-foreground mt-3 text-xs">
          Participants and Tracts are derived from the roster and cannot be typed. A household counts as taking part in
          the first week it reports tracts, so the weekly figures add up to the campaign total without counting a family
          twice. Door hangers are never attributed to a household.
        </p>
      </CardContent>
    </Card>
  )
}

/** One roster row's value for a sort key: 'name' | 'size' | 'goal' | 'total' | 'week:<i>'. */
const rosterColumn = dataTableColumns<RosterEntry>()

function RosterCard({
  campaignId,
  weeks,
  roster,
  totals,
  onSaveTracts,
  onSaveEntry,
  onRemove,
  onRepoint,
}: {
  campaignId: number
  weeks: CampaignDetail['weeks']
  roster: RosterEntry[]
  totals: CampaignDetail['totals']
  onSaveTracts: (householdId: number, weekNo: number, v: number | null) => void
  onSaveEntry: (householdId: number, size: number, goal: number | null) => void
  onRemove: (householdId: number) => void
  onRepoint: (fromHouseholdId: number, householdId: number) => void
}) {
  const [adding, setAdding] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [search, setSearch] = useState('')
  // Unsorted means the hand-arranged roster order, which is how the sheet is
  // read aloud — so sorting is a view on top of it, never a replacement.
  const [sort, setSort] = useState<TableSort>(null)

  // Rosters are copied forward from the previous campaign, so a fresh campaign
  // starts full of households that may never report. "Empty" is the strict
  // sense the participant rule uses: not one week with tracts above zero.
  const empties = roster.filter((r) => !r.tracts.some((t) => t !== null && t > 0))

  // Search here, sort in the table. Both are local to this table: the totals row and
  // every campaign figure stay derived from the whole roster.
  const q = search.trim().toLowerCase()
  const shown = q ? roster.filter((r) => r.householdName.toLowerCase().includes(q)) : roster

  const weekTotals = weeks.map((w) => w.tracts)
  const goalTotal = totals.rosterGoal

  // Every active household, minus the ones already on this campaign, plus the
  // row's own — repointing is a swap, so the current value has to stay listed.
  const {data: households} = useQuery(fillAmericaQueries.households(false))
  const onRoster = new Set(roster.map((r) => r.householdId))
  const householdOptions = (ownId: number, ownName: string, ownActive: boolean) => [
    {value: String(ownId), label: ownActive ? ownName : `${ownName} (retired)`},
    ...(households ?? []).filter((h) => !onRoster.has(h.id)).map((h) => ({value: String(h.id), label: h.name})),
  ]

  // Unsorted (a third click) is the hand-arranged roster order; blanks sort last either way.
  const rosterColumns = rosterColumn.columns([
    rosterColumn.accessor((r) => r.householdName, {
      id: 'name',
      header: 'Household',
      sortFn: 'text',
      meta: {cellClassName: 'p-1'},
      footer: () => 'Total',
      cell: ({row}) => (
        <SearchableSelect
          value={String(row.original.householdId)}
          onValueChange={(v) => onRepoint(row.original.householdId, Number(v))}
          options={householdOptions(row.original.householdId, row.original.householdName, row.original.householdActive)}
          className="w-52"
        />
      ),
    }),
    rosterColumn.accessor((r) => r.size, {
      id: 'size',
      header: 'Size',
      sortFn: 'basic',
      meta: {
        headerClassName: 'w-20',
        cellClassName: 'p-1',
        align: 'center',
        footerClassName: 'text-center tabular-nums',
      },
      footer: () => roster.reduce((a, r) => a + r.size, 0).toLocaleString(),
      cell: ({row}) => (
        <NumberCell
          value={row.original.size}
          className="mx-auto w-14"
          onCommit={(v) => onSaveEntry(row.original.householdId, Math.max(1, v ?? 1), row.original.goal)}
        />
      ),
    }),
    rosterColumn.accessor((r) => r.goal ?? undefined, {
      id: 'goal',
      header: 'Goal',
      sortFn: 'basic',
      sortUndefined: 'last',
      meta: {
        headerClassName: 'w-24',
        cellClassName: 'p-1',
        align: 'center',
        footerClassName: 'text-center tabular-nums',
      },
      footer: () => (goalTotal ? goalTotal.toLocaleString() : '—'),
      cell: ({row}) => (
        <NumberCell
          value={row.original.goal}
          className="mx-auto w-16"
          onCommit={(v) => onSaveEntry(row.original.householdId, row.original.size, v)}
        />
      ),
    }),
    ...weeks.map((w, i) =>
      rosterColumn.accessor((r) => r.tracts[i] ?? undefined, {
        id: `week:${i}`,
        header: weekLabel(w.weekDate),
        sortFn: 'basic',
        sortUndefined: 'last',
        meta: {
          headerClassName: 'w-24',
          cellClassName: 'p-1',
          align: 'center',
          footerClassName: 'text-center tabular-nums',
        },
        footer: () => weekTotals[i].toLocaleString(),
        cell: ({row}) => (
          <NumberCell
            value={row.original.tracts[i] ?? null}
            className="mx-auto w-16"
            onCommit={(v) => onSaveTracts(row.original.householdId, w.weekNo, v)}
          />
        ),
      }),
    ),
    rosterColumn.accessor((r) => r.total, {
      id: 'total',
      header: 'Total',
      sortFn: 'basic',
      meta: {
        align: 'right',
        cellClassName: 'text-right font-semibold tabular-nums',
        footerClassName: 'text-right tabular-nums',
      },
      footer: () => totals.tracts.toLocaleString(),
      cell: ({getValue}) => getValue().toLocaleString(),
    }),
    rosterColumn.display({
      id: 'remove',
      header: '',
      meta: {headerClassName: 'w-12'},
      cell: ({row}) => (
        <Button
          variant="ghost"
          size="icon"
          title="Remove from this campaign"
          onClick={() => onRemove(row.original.householdId)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ),
    }),
  ])

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle>Roster</CardTitle>
        <div className="flex items-center gap-2">
          {empties.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => setClearing(true)}>
              <Eraser className="mr-2 h-4 w-4" />
              Clear {empties.length} empty
            </Button>
          )}
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add household
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          onClear={() => setSearch('')}
          placeholder="Find a household…"
          containerClassName="sm:max-w-xs"
        />
        <div className="overflow-x-auto">
          <DataTable
            data={shown}
            columns={rosterColumns}
            getRowId={(r) => String(r.id)}
            sort={sort}
            onSortChange={setSort}
            allowUnsorted
            rowClassName={(row) => (row.original.householdActive ? undefined : 'opacity-60')}
            emptyMessage={q ? `No household matches “${search.trim()}”.` : 'No households on this campaign yet.'}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Blank is not zero: leave a cell empty when a household reported nothing. Size is this campaign&rsquo;s
          headcount and is stored per campaign, so editing it never restates an earlier one.
          {q ? ` Showing ${shown.length} of ${roster.length} households — the Total row stays campaign-wide.` : ''}
        </p>
      </CardContent>

      <Dialog open={clearing} onOpenChange={(v) => !v && setClearing(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear {empties.length} empty households?</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">
            Removes households that reported no tracts in any week of this campaign. It only affects this
            campaign&rsquo;s roster — the households themselves, and every other campaign they are on, are untouched.
            Add any of them back at any time.
          </p>
          <div className="max-h-48 overflow-y-auto rounded-md border p-3 text-sm">
            {empties.map((r) => (
              <div key={r.id}>{r.householdName}</div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearing(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                empties.forEach((r) => onRemove(r.householdId))
                setClearing(false)
              }}
            >
              Clear {empties.length}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddHouseholdDialog
        open={adding}
        campaignId={campaignId}
        alreadyOn={new Set(roster.map((r) => r.householdId))}
        onClose={() => setAdding(false)}
        onPick={(householdId) => {
          onSaveEntry(householdId, 1, null)
          setAdding(false)
        }}
      />
    </Card>
  )
}

function AddHouseholdDialog({
  open,
  alreadyOn,
  onClose,
  onPick,
}: {
  open: boolean
  campaignId: number
  alreadyOn: Set<number>
  onClose: () => void
  onPick: (householdId: number) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add household to this campaign</DialogTitle>
        </DialogHeader>
        {open ? <AddHouseholdForm alreadyOn={alreadyOn} onClose={onClose} onPick={onPick} /> : null}
      </DialogContent>
    </Dialog>
  )
}

const addHouseholdSchema = z
  .object({picked: z.string(), newName: z.string()})
  .refine((v) => v.picked || v.newName.trim(), {message: 'Pick a household or name a new one', path: ['picked']})

/** Pick a household that isn't on yet, or name a new one: a typed name wins. */
function AddHouseholdForm({
  alreadyOn,
  onClose,
  onPick,
}: {
  alreadyOn: Set<number>
  onClose: () => void
  onPick: (householdId: number) => void
}) {
  const qc = useQueryClient()
  const {data: households} = useQuery(fillAmericaQueries.households(false))
  const available = (households ?? []).filter((h) => !alreadyOn.has(h.id))

  const create = useMutation({
    mutationFn: (name: string) => createHousehold(name),
    onSuccess: (row) => {
      qc.invalidateQueries({queryKey: queryKeys.fillAmericaHouseholds()})
      onPick(row.id)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not create household'),
  })

  const form = useAppForm({
    defaultValues: {picked: '', newName: ''},
    validators: {onChange: addHouseholdSchema},
    onSubmit: ({value}) => {
      if (value.newName.trim()) return create.mutateAsync(value.newName.trim()).catch(() => {})
      onPick(Number(value.picked))
    },
  })
  const creating = useSelector(form.store, (st) => st.values.newName.trim().length > 0)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-4">
        <form.AppField name="picked">
          {(f) => (
            <f.SelectField
              label="Existing household"
              options={available.map((h) => ({value: String(h.id), label: h.name}))}
              placeholder={available.length ? 'Search households…' : 'All households are already on'}
            />
          )}
        </form.AppField>
        <form.AppField name="newName">
          {(f) => <f.TextField id="fa-new-household" label="Or create a new one" placeholder="Newcombs" />}
        </form.AppField>
      </div>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton pendingLabel="Adding…">{creating ? <>Create &amp; add</> : 'Add'}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}

/** The campaign's biggest single-week efforts. All-time boards are slice 3. */
function TopEffortsCard({roster, weeks}: {roster: RosterEntry[]; weeks: CampaignDetail['weeks']}) {
  const top = useMemo(() => {
    const rows: {name: string; week: string; tracts: number}[] = []
    for (const r of roster) {
      r.tracts.forEach((t, i) => {
        if (t !== null && t > 0 && weeks[i])
          rows.push({name: r.householdName, week: weekLabel(weeks[i].weekDate), tracts: t})
      })
    }
    return rows.sort((a, b) => b.tracts - a.tracts).slice(0, 10)
  }, [roster, weeks])

  if (top.length === 0) return null

  const topColumn = dataTableColumns<(typeof top)[number]>()
  const topColumns = topColumn.columns([
    topColumn.display({
      id: 'rank',
      header: '#',
      meta: {headerClassName: 'w-12', cellClassName: 'text-muted-foreground tabular-nums'},
      cell: ({row}) => {
        const i = row.index
        return i + 1
      },
    }),
    topColumn.display({
      id: 'household',
      header: 'Household',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const t = row.original
        return t.name
      },
    }),
    topColumn.display({
      id: 'week',
      header: 'Week',

      cell: ({row}) => {
        const t = row.original
        return t.week
      },
    }),
    topColumn.display({
      id: 'tracts',
      header: 'Tracts',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right font-semibold tabular-nums'},
      cell: ({row}) => {
        const t = row.original
        return t.tracts.toLocaleString()
      },
    }),
  ])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top 10 single-week efforts</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <DataTable data={top} columns={topColumns} />
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * This campaign against the same Season a year earlier — never against the
 * previous campaign, which is usually a different Season, and Season dominates
 * the result. Read off the campaign list, which every metric is already derived
 * on, rather than a second endpoint.
 */
function SeasonalComparison({campaignId, totals}: {campaignId: number; totals: CampaignDetail['totals']}) {
  const {data: campaigns} = useQuery(fillAmericaQueries.campaigns())

  const previous = useMemo(() => {
    // The list arrives newest-first; the predecessor rule wants ascending.
    const asc = (campaigns ?? []).toSorted((a, b) => a.startDate.localeCompare(b.startDate))
    const i = asc.findIndex((c) => c.id === campaignId)
    if (i < 0) return null
    const j = seasonalPredecessors(asc)[i]
    return j >= 0 ? asc[j] : null
  }, [campaigns, campaignId])

  if (!previous) return null

  return (
    <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <span>
        vs <span className="text-foreground font-medium">{previous.title}</span>
      </span>
      <Delta label="Tracts" now={totals.tracts} then={previous.tracts} />
      <Delta label="Door Hangers" now={totals.doorHangers} then={previous.doorHangers} />
      <Delta label="Participants" now={totals.uniqueParticipants} then={previous.uniqueParticipants} />
    </p>
  )
}

function Delta({label, now, then}: {label: string; now: number; then: number}) {
  const pct = then > 0 ? Math.round(((now - then) / then) * 100) : null
  const up = now >= then
  return (
    <span className="tabular-nums">
      {label} <span className="text-foreground font-medium">{now.toLocaleString()}</span> vs {then.toLocaleString()}
      {pct !== null && (
        <span className={`ml-1 font-medium ${up ? 'text-green-600' : 'text-red-600'}`}>
          {pct >= 0 ? '+' : ''}
          {pct}%
        </span>
      )}
    </span>
  )
}

/** Tracts and Door Hangers side by side, one pair per Campaign Week. */
function WeekChartCard({weeks}: {weeks: CampaignDetail['weeks']}) {
  const data = weeks.map((w) => ({
    week: weekLabel(w.weekDate),
    tracts: w.tracts,
    doorHangers: w.doorHangers ?? 0,
  }))
  // Nothing recorded yet is three empty columns, which says less than no chart.
  if (!data.some((d) => d.tracts > 0 || d.doorHangers > 0)) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>By week</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="week" tick={{fontSize: 12, fill: 'var(--muted-foreground)'}} tickLine={false} />
            <YAxis
              allowDecimals={false}
              tick={{fontSize: 12, fill: 'var(--muted-foreground)'}}
              width={45}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{fill: 'var(--muted)', opacity: 0.4}}
              content={({active, payload, label}) => {
                if (!active || !payload?.length) return null
                return (
                  <div className="bg-card rounded-lg border px-3 py-2 shadow-md">
                    <p className="mb-1 text-sm font-medium">Week of {label}</p>
                    {payload.map((e) => (
                      <p key={e.name} className="text-muted-foreground text-xs">
                        <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{backgroundColor: e.color}} />
                        {e.name}:{' '}
                        <span className="text-foreground font-medium">{Number(e.value).toLocaleString()}</span>
                      </p>
                    ))}
                  </div>
                )
              }}
            />
            <Legend wrapperStyle={{fontSize: 12}} />
            <Bar dataKey="tracts" name="Tracts" fill="var(--primary)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="doorHangers" name="Door Hangers" fill="#3b82f6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

/**
 * Tracks its own text while focused so a refetch cannot clobber a half-typed
 * value, and commits on blur. An empty box commits null, never 0.
 */
function NumberCell({
  value,
  className,
  onCommit,
  inputId,
}: {
  value: number | null
  className?: string
  onCommit: (v: number | null) => void
  inputId?: string
}) {
  const external = value === null ? '' : String(value)
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? external

  return (
    <Input
      id={inputId}
      className={`h-8 px-1 text-center tabular-nums ${className ?? ''}`}
      inputMode="numeric"
      value={shown}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
      onFocus={() => setDraft(external)}
      onBlur={() => {
        const next = shown.trim() === '' ? null : Number(shown)
        setDraft(null)
        if (next !== value) onCommit(next)
      }}
      onKeyDown={(e) => {
        if (isEnterKey(e)) e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
}
