import {useAppForm} from '@/components/form/app-form'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {DateRangePicker} from '@/components/ui/date-range-picker'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import type {PageSize} from '@/components/ui/pagination'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {type CampaignSummary, createCampaign} from '@/lib/fill-america-api'
import {
  SEASONS,
  SEASON_LABELS,
  type Season,
  campaignWeekDates,
  defaultSeason,
  defaultTitle,
  weekLabel,
} from '@/lib/fill-america-core'
import {fillAmericaQueries, invalidateFillAmericaTotals} from '@/lib/queries/fill-america'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, getRouteApi, useNavigate} from '@tanstack/react-router'
import {ArrowRight, Megaphone, Plus} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

import {FillAmericaDashboard} from './campaign-dashboard'

// Four campaigns a year, so the default page holds roughly two and a half
// years. "All" is there because eighteen campaigns is still a scannable list.
const CAMPAIGNS_PAGE_SIZES: PageSize[] = [10, 25, 50, 'all']

const pad2 = (n: number) => String(n).padStart(2, '0')

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** The Saturday on or before a date — every campaign so far starts on one. */
function nearestSaturday(iso: string): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7))
  return d.toISOString().slice(0, 10)
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// A campaign is worth a shortcut while it is running and for a fortnight after
// it ends — the window in which numbers are still coming in from families.
const LIVE_WINDOW_DAYS = 14

function dayDelta(fromIso: string, toIso: string): number {
  return Math.round((new Date(toIso + 'T12:00:00').getTime() - new Date(fromIso + 'T12:00:00').getTime()) / 86400000)
}

/** The one campaign to surface at the top: running now, else the last one to finish inside the window. */
function liveCampaign(campaigns: CampaignSummary[], today: string): CampaignSummary | null {
  const ongoing = campaigns.filter((c) => c.startDate <= today && c.endDate >= today)
  if (ongoing.length > 0) return [...ongoing].sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
  const cutoff = addDaysIso(today, -LIVE_WINDOW_DAYS)
  const recent = campaigns.filter((c) => c.endDate < today && c.endDate >= cutoff)
  return [...recent].sort((a, b) => b.endDate.localeCompare(a.endDate))[0] ?? null
}

/**
 * Per-column shading, as the spreadsheet this replaces does it: each column is
 * scaled independently between its own smallest and largest value, so a column
 * of thousands and a column of dozens are both readable. Zero gets no fill at
 * all, which is what makes an empty campaign obvious at a glance.
 *
 * The tint is a fixed green at varying alpha rather than a palette of solid
 * colours, so it composes over whichever surface the active theme paints and
 * never fights the foreground text.
 */
function heatScale(values: number[]) {
  const present = values.filter((v) => v > 0)
  const min = Math.min(...present)
  const max = Math.max(...present)
  return (v: number): React.CSSProperties | undefined => {
    if (!present.length || v <= 0) return undefined
    const t = max === min ? 1 : (v - min) / (max - min)
    return {backgroundColor: `color-mix(in oklab, var(--primary) ${8 + t * 30}%, transparent)`}
  }
}

const routeApi = getRouteApi('/_app/fill-america/')

export function FillAmericaCampaignListPage() {
  const navigate = useNavigate({from: '/fill-america/'})
  const [manualOpen, setManualOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState<PageSize>(10)

  // Narrowing the search can leave the table on a page that no longer exists.
  const [lastSearch, setLastSearch] = useState(search)
  if (lastSearch !== search) {
    setLastSearch(search)
    setPage(1)
  }

  // The command palette's "New Campaign" lands here with ?new=1. Derived rather
  // than pushed into state by an effect, so arriving with the param opens the
  // dialog on the first render.
  const wantsNew = routeApi.useSearch().new === 1
  const open = manualOpen || wantsNew
  // Returns the navigation that strips ?new, so a caller about to navigate again can wait for it:
  // TanStack Router merges a replace and a push made in the same tick, and the replace is lost
  // (Back would land on ?new=1 and reopen the dialog).
  const setOpen = (next: boolean): Promise<void> => {
    setManualOpen(next)
    if (!next && wantsNew) return navigate({search: (prev) => ({...prev, new: undefined}), replace: true})
    return Promise.resolve()
  }

  const {data: campaigns, isLoading} = useQuery(fillAmericaQueries.campaigns())

  if (isLoading) return <PageSpinner />

  const live = liveCampaign(campaigns ?? [], todayIso())

  const q = search.trim().toLowerCase()
  const filtered = (campaigns ?? []).filter(
    (c) => !q || c.title.toLowerCase().includes(q) || SEASON_LABELS[c.season].toLowerCase().includes(q),
  )

  // Scaled across every campaign, not just the filtered ones, so searching does
  // not silently rescale the colours under you.
  const all = campaigns ?? []
  const heatParticipants = heatScale(all.map((c) => c.uniqueParticipants))
  const heatTracts = heatScale(all.map((c) => c.tracts))
  const heatHangers = heatScale(all.map((c) => c.doorHangers))

  const column = dataTableColumns<(typeof filtered)[number]>()
  const columns = column.columns([
    column.display({
      id: 'campaign',
      header: 'Campaign',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const c = row.original
        return c.title
      },
    }),
    column.display({
      id: 'season',
      header: 'Season',

      cell: ({row}) => {
        const c = row.original
        return <Badge variant="secondary">{SEASON_LABELS[c.season]}</Badge>
      },
    }),
    column.display({
      id: 'weeks',
      header: 'Weeks',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums'},
      cell: ({row}) => {
        const c = row.original
        return c.weekCount
      },
    }),
    column.display({
      id: 'households',
      header: 'Households',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center tabular-nums'},
      cell: ({row}) => {
        const c = row.original
        return c.householdCount
      },
    }),
    column.display({
      id: 'participants',
      header: 'Participants',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right tabular-nums'},
      cell: ({row}) => {
        const c = row.original
        return c.uniqueParticipants.toLocaleString()
      },
    }),
    column.display({
      id: 'hangerGoal',
      header: 'Hanger Goal',
      meta: {headerClassName: 'text-right', cellClassName: 'text-muted-foreground text-right tabular-nums'},
      cell: ({row}) => {
        const c = row.original
        return c.doorHangerGoal ? c.doorHangerGoal.toLocaleString() : '—'
      },
    }),
    column.display({
      id: 'tractGoal',
      header: 'Tract Goal',
      meta: {headerClassName: 'text-right', cellClassName: 'text-muted-foreground text-right tabular-nums'},
      cell: ({row}) => {
        const c = row.original
        return c.rosterGoal ? c.rosterGoal.toLocaleString() : '—'
      },
    }),
    column.display({
      id: 'tracts',
      header: 'Tracts',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right tabular-nums'},
      cell: ({row}) => {
        const c = row.original
        return c.tracts.toLocaleString()
      },
    }),
    column.display({
      id: 'doorHangers',
      header: 'Door Hangers',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right tabular-nums'},
      cell: ({row}) => {
        const c = row.original
        return c.doorHangers.toLocaleString()
      },
    }),
  ])

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="mb-6 flex items-center gap-3">
        <Megaphone className="h-6 w-6" />
        <h2 className="text-2xl font-bold">Fill America</h2>
        <Button className="ml-auto" onClick={() => setOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Campaign
        </Button>
      </div>

      <LiveCampaignCard campaign={live} />

      <FillAmericaDashboard />

      <Card size="sm">
        <CardContent className="space-y-3 p-4">
          <SearchInput value={search} onChange={setSearch} placeholder="Search campaigns…" />
          <DataTable
            containerClassName="overflow-x-auto"
            data={filtered}
            paging={{
              page,
              onPageChange: setPage,
              pageSize: size,
              noun: 'campaigns',
              sizeOptions: CAMPAIGNS_PAGE_SIZES,
              onPageSizeChange: (next) => {
                setSize(next)
                setPage(1)
              },
            }}
            getCellProps={(cell) => {
              const c = cell.row.original
              if (cell.column.id === 'participants') return {style: heatParticipants(c.uniqueParticipants)}
              if (cell.column.id === 'tracts') return {style: heatTracts(c.tracts)}
              if (cell.column.id === 'doorHangers') return {style: heatHangers(c.doorHangers)}
            }}
            columns={columns}
            getRowId={(c) => String(c.id)}
            onRowClick={(c) => navigate({to: '/fill-america/$id', params: {id: String(c.id)}})}
            emptyMessage={q ? 'No campaigns match that search.' : 'No campaigns yet. Create one to get started.'}
          />
        </CardContent>
      </Card>

      <NewCampaignDialog
        open={open}
        onClose={() => setOpen(false)}
        onCreated={(id) => navigate({to: '/fill-america/$id', params: {id: String(id)}})}
      />
    </div>
  )
}

/**
 * The shortcut at the top of the page. A campaign is three weeks of numbers
 * arriving a family at a time, and the list it sits in is below a full
 * dashboard — so while one is live it gets its own row, with the figures that
 * say whether anything still needs entering.
 */
function LiveCampaignCard({campaign}: {campaign: CampaignSummary | null}) {
  const status = useMemo(() => {
    if (!campaign) return ''
    const today = todayIso()
    if (campaign.endDate < today) {
      const days = dayDelta(campaign.endDate, today)
      return days <= 1 ? 'Finished yesterday' : `Finished ${days} days ago`
    }
    const week = Math.floor(dayDelta(campaign.startDate, today) / 7) + 1
    const left = dayDelta(today, campaign.endDate)
    const ends = left === 0 ? 'ends today' : left === 1 ? 'ends tomorrow' : `${left} days left`
    return `Week ${Math.min(week, campaign.weekCount)} of ${campaign.weekCount} · ${ends}`
  }, [campaign])

  if (!campaign) return null

  const pct = campaign.doorHangerGoal ? Math.round((campaign.doorHangers / campaign.doorHangerGoal) * 100) : null

  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
        <div className="min-w-48">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold">{campaign.title}</span>
            <Badge variant="secondary">{SEASON_LABELS[campaign.season]}</Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            {status} · from {weekLabel(campaign.startDate)}
          </p>
        </div>
        <Stat label="Tracts" value={campaign.tracts.toLocaleString()} />
        <Stat label="Participants" value={campaign.uniqueParticipants.toLocaleString()} />
        <Stat
          label="Door Hangers"
          value={
            pct === null ? campaign.doorHangers.toLocaleString() : `${campaign.doorHangers.toLocaleString()} · ${pct}%`
          }
        />
        <Button asChild className="ml-auto">
          <Link to="/fill-america/$id" params={{id: String(campaign.id)}}>
            Enter numbers
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

function Stat({label, value}: {label: string; value: string}) {
  return (
    <div>
      <p className="text-muted-foreground text-xs uppercase tracking-wide">{label}</p>
      <p className="text-xl font-bold tabular-nums">{value}</p>
    </div>
  )
}

function NewCampaignDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => Promise<void>
  onCreated: (id: number) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Campaign</DialogTitle>
          <DialogDescription>
            Weeks are derived from the dates. The roster copies forward from the previous campaign.
          </DialogDescription>
        </DialogHeader>
        {open ? <NewCampaignForm onClose={onClose} onCreated={onCreated} /> : null}
      </DialogContent>
    </Dialog>
  )
}

const newCampaignSchema = z
  .object({
    startDate: z.string(),
    endDate: z.string(),
    season: z.enum(SEASONS as unknown as [Season, ...Season[]]),
    title: z.string(),
    goal: z.string(),
  })
  .superRefine((v, ctx) => {
    if (!v.startDate || !v.endDate || v.endDate < v.startDate)
      ctx.addIssue({code: 'custom', message: 'End date must be on or after the start date.', path: ['endDate']})
  })

/** Mounted with the dialog, so every New Campaign starts from the coming Saturday. */
function NewCampaignForm({onClose, onCreated}: {onClose: () => Promise<void>; onCreated: (id: number) => void}) {
  const qc = useQueryClient()
  const start = nearestSaturday(todayIso())
  // Three weeks is what every campaign has been; the end date stays editable
  // and the week count follows it.
  const end = addDaysIso(start, 14)

  const create = useMutation({
    mutationFn: createCampaign,
    onSuccess: async (row) => {
      // A new campaign is a new point on the dashboard's campaign axis, so its charts go too.
      invalidateFillAmericaTotals(qc)
      // Strip ?new first, so the push below adds a history entry after a clean /fill-america.
      await onClose()
      onCreated(row.id)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to create campaign'),
  })

  const form = useAppForm({
    defaultValues: {
      startDate: start,
      endDate: end,
      season: defaultSeason(start),
      title: defaultTitle(start, end),
      goal: '',
    } as z.input<typeof newCampaignSchema>,
    validators: {onChange: newCampaignSchema},
    onSubmit: ({value}) =>
      create
        .mutateAsync({
          startDate: value.startDate,
          endDate: value.endDate,
          season: value.season,
          // A title the person typed; otherwise the server derives the same default shown here.
          title: form.getFieldMeta('title')?.isDirty && value.title.trim() ? value.title.trim() : undefined,
          doorHangerGoal: value.goal.trim() === '' ? null : Number(value.goal),
        })
        .catch(() => {}),
  })
  const startDate = useSelector(form.store, (st) => st.values.startDate)
  const endDate = useSelector(form.store, (st) => st.values.endDate)
  const valid = startDate && endDate && endDate >= startDate
  const weeks = valid ? campaignWeekDates(startDate, endDate) : []

  function changeRange(nextStart: string, nextEnd: string) {
    form.setFieldValue('startDate', nextStart)
    form.setFieldValue('endDate', nextEnd)
    // Season and title follow the dates until the person sets them.
    if (!form.getFieldMeta('season')?.isDirty && nextStart)
      form.setFieldValue('season', defaultSeason(nextStart), {dontUpdateMeta: true})
    if (!form.getFieldMeta('title')?.isDirty && nextStart && nextEnd && nextEnd >= nextStart)
      form.setFieldValue('title', defaultTitle(nextStart, nextEnd), {dontUpdateMeta: true})
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Dates</Label>
          {/* No presets: none of the standing ranges ("Year to date", "Last 30
              days") describes a campaign, which is a specific fortnight. */}
          <DateRangePicker
            value={{from: startDate, to: endDate}}
            onChange={(r) => changeRange(r.from, r.to)}
            presets={[]}
            className="w-full"
          />
        </div>

        <p
          className={valid ? 'text-muted-foreground text-sm' : 'text-destructive text-sm'}
          role={valid ? undefined : 'alert'}
        >
          {valid ? (
            <>
              <span className="text-foreground font-medium">{weeks.length} weeks</span> —{' '}
              {weeks.map((w) => w.slice(5)).join(', ')}
            </>
          ) : (
            'End date must be on or after the start date.'
          )}
        </p>

        <form.AppField name="season">
          {(f) => (
            <f.SelectField
              label="Season"
              searchable={false}
              className="w-full"
              options={SEASONS.map((x) => ({value: x, label: SEASON_LABELS[x]}))}
            />
          )}
        </form.AppField>

        <form.AppField name="goal">
          {(f) => (
            <f.TextField
              id="fa-goal"
              label="Door hanger goal"
              inputMode="numeric"
              placeholder="Optional"
              format={(raw) => raw.replace(/[^\d]/g, '')}
            />
          )}
        </form.AppField>

        <form.AppField name="title">{(f) => <f.TextField id="fa-title" label="Title" />}</form.AppField>
      </div>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton disabled={!valid} pendingLabel="Creating…">
            Create
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
