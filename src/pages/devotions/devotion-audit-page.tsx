import {ChainRepairButton} from '@/components/devotions/chain-repair-dialog'
import {PageHeader} from '@/components/page-header'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {PageSpinner} from '@/components/ui/spinner'
import {type DevotionAudit, fixChainRoot, linkGuestReairs, updateChainIgnores} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Link2, Wrench, X} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

function fmtDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})
}

type Audit = DevotionAudit
const pad3 = (n: number) => String(n).padStart(3, '0')

function DevotionLink({id, number}: {id: number; number: number}) {
  return (
    <Link to="/devotions/$id" params={{id: String(id)}} className="text-primary hover:underline font-medium">
      #{pad3(number)}
    </Link>
  )
}

function FixRootButton({id}: {id: number}) {
  const qc = useQueryClient()
  const fixRoot = useMutation({
    mutationFn: (id: number) => fixChainRoot(id),
    onSuccess: (data, id) => {
      qc.invalidateQueries({queryKey: queryKeys.devotionAudit})
      qc.invalidateQueries({queryKey: queryKeys.devotion(id)})
      qc.invalidateQueries({queryKey: queryKeys.devotionChainAudit(id)})
      const tail = data.newChain[data.newChain.length - 1]
      toast.success(
        data.resolved
          ? `Chain extended to #${String(tail).padStart(3, '0')} (${data.newChain.length} entries)`
          : `Chain extended but still terminates at a revisit — investigate #${tail}`,
      )
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to fix chain'),
  })

  return (
    <Button size="sm" variant="outline" onClick={() => fixRoot.mutate(id)} disabled={fixRoot.isPending}>
      <Wrench className="h-3.5 w-3.5" />
      Fix
    </Button>
  )
}

const gapColumn = dataTableColumns<Audit['missingDates'][number]>()
const gapColumns = gapColumn.columns([
  gapColumn.display({id: 'after', header: 'After', cell: ({row}) => fmtDate(row.original.after)}),
  gapColumn.display({id: 'before', header: 'Before', cell: ({row}) => fmtDate(row.original.before)}),
  gapColumn.display({
    id: 'days',
    header: 'Days',
    meta: {align: 'right', cellClassName: 'text-right'},
    cell: ({row}) => row.original.days,
  }),
])

const noRefColumn = dataTableColumns<Audit['noReference'][number]>()
const noReferenceColumns = noRefColumn.columns([
  noRefColumn.display({id: 'number', header: '#', cell: ({row}) => <DevotionLink {...row.original} />}),
  noRefColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
  noRefColumn.display({id: 'type', header: 'Type', cell: ({row}) => row.original.devotionType}),
  noRefColumn.display({
    id: 'speaker',
    header: 'Speaker',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => row.original.guestSpeaker || '\u2014',
  }),
])

const noNumberColumn = dataTableColumns<Audit['guestsNoNumber'][number]>()
const guestsNoNumberColumns = noNumberColumn.columns([
  noNumberColumn.display({id: 'number', header: '#', cell: ({row}) => <DevotionLink {...row.original} />}),
  noNumberColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
  noNumberColumn.display({id: 'speaker', header: 'Speaker', cell: ({row}) => row.original.guestSpeaker || '\u2014'}),
])

const noSpeakerColumn = dataTableColumns<Audit['guestsNoSpeaker'][number]>()
const guestsNoSpeakerColumns = noSpeakerColumn.columns([
  noSpeakerColumn.display({id: 'number', header: '#', cell: ({row}) => <DevotionLink {...row.original} />}),
  noSpeakerColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
])

const brokenColumn = dataTableColumns<Audit['brokenChains'][number]>()
const brokenChainColumns = brokenColumn.columns([
  brokenColumn.display({id: 'number', header: 'Revisit', cell: ({row}) => <DevotionLink {...row.original} />}),
  brokenColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
  brokenColumn.display({
    id: 'scripture',
    header: 'Scripture',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => row.original.bibleReference || '—',
  }),
  brokenColumn.display({
    id: 'chain',
    header: 'Current Chain',
    cell: ({row}) => (
      <div className="flex flex-wrap gap-1">
        {row.original.referencedDevotions.length === 0 ? (
          <span className="text-xs text-muted-foreground">empty</span>
        ) : (
          row.original.referencedDevotions.map((n) => (
            <Badge key={n} variant="outline" className="text-xs">
              #{pad3(n)}
            </Badge>
          ))
        )}
      </div>
    ),
  }),
  brokenColumn.display({
    id: 'missing',
    header: 'Missing',
    cell: ({row}) => (
      <div className="flex flex-wrap gap-1">
        {row.original.missing.map((m) => (
          <Badge key={m.number} variant="destructive" className="text-xs">
            #{pad3(m.number)} ({m.type})
          </Badge>
        ))}
      </div>
    ),
  }),
])

const lineageColumn = dataTableColumns<Audit['chainLineageIssues'][number]>()
const lineageColumns = lineageColumn.columns([
  lineageColumn.display({id: 'number', header: 'Revisit', cell: ({row}) => <DevotionLink {...row.original} />}),
  lineageColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
  lineageColumn.display({
    id: 'root',
    header: 'Root',
    meta: {cellClassName: 'text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => (row.original.rootNumber != null ? `#${pad3(row.original.rootNumber)}` : '—'),
  }),
  lineageColumn.display({
    id: 'issue',
    header: 'Issue',
    cell: ({row}) => (
      <Badge variant={row.original.issueType === 'missing-siblings' ? 'outline' : 'destructive'} className="text-xs">
        {row.original.issueType}
      </Badge>
    ),
  }),
  lineageColumn.display({
    id: 'details',
    header: 'Details',
    cell: ({row}) => (
      <div className="space-y-1">
        <div className="text-muted-foreground">{row.original.detail}</div>
        {row.original.related.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {row.original.related.map((r) => (
              <Badge key={r.number} variant="outline" className="text-xs">
                #{pad3(r.number)}
              </Badge>
            ))}
          </div>
        )}
      </div>
    ),
  }),
  lineageColumn.display({
    id: 'actions',
    header: 'Actions',
    meta: {align: 'right', cellClassName: 'text-right'},
    cell: ({row}) => (row.original.issueType === 'root-is-revisit' ? <FixRootButton id={row.original.id} /> : null),
  }),
])

const mismatchColumn = dataTableColumns<Audit['mismatchedRevisits'][number]>()
const mismatchedColumns = mismatchColumn.columns([
  mismatchColumn.display({id: 'number', header: 'Revisit', cell: ({row}) => <DevotionLink {...row.original} />}),
  mismatchColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
  mismatchColumn.display({id: 'scripture', header: 'Revisit Scripture', cell: ({row}) => row.original.bibleReference}),
  mismatchColumn.display({
    id: 'original',
    header: 'Original',
    meta: {cellClassName: 'text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => `#${pad3(row.original.originalNumber)} · ${fmtDate(row.original.originalDate)}`,
  }),
  mismatchColumn.display({
    id: 'originalScripture',
    header: 'Original Scripture',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => row.original.originalBibleReference || '—',
  }),
])

type PossibleReair = Audit['possibleGuestReairs'][number]

/** Link guest re-airs to the earlier airing, or dismiss a suggestion ("not a re-air of"). */
function useGuestReairActions() {
  const qc = useQueryClient()
  const refresh = (ids: number[]) => {
    qc.invalidateQueries({queryKey: queryKeys.devotionAudit})
    for (const id of ids) qc.invalidateQueries({queryKey: queryKeys.devotion(id)})
  }
  const link = useMutation({
    mutationFn: (rows: PossibleReair[]) => linkGuestReairs(rows.map((r) => ({id: r.id, number: r.candidate.number}))),
    onSuccess: (data, rows) => {
      refresh(rows.map((r) => r.id))
      toast.success(`Marked ${data.linked} guest devotional${data.linked === 1 ? '' : 's'} as re-airs`)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to link re-airs'),
  })
  const dismiss = useMutation({
    mutationFn: (row: PossibleReair) => updateChainIgnores(row.id, {add: [row.candidate.number]}),
    onSuccess: (_data, row) => refresh([row.id]),
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to dismiss'),
  })
  return {link, dismiss}
}

function GuestReairActions({row}: {row: PossibleReair}) {
  const {link, dismiss} = useGuestReairActions()
  const busy = link.isPending || dismiss.isPending
  return (
    <div className="flex justify-end gap-1.5">
      <Button size="sm" variant="outline" onClick={() => link.mutate([row])} disabled={busy}>
        <Link2 className="h-3.5 w-3.5" />
        Re-air
      </Button>
      <Button size="sm" variant="ghost" onClick={() => dismiss.mutate(row)} disabled={busy} title="Not a re-air">
        <X className="h-3.5 w-3.5" />
        Not one
      </Button>
    </div>
  )
}

function LinkAllReairsButton({rows}: {rows: PossibleReair[]}) {
  const {link} = useGuestReairActions()
  return (
    <Button size="sm" onClick={() => link.mutate(rows)} disabled={link.isPending}>
      <Link2 className="h-3.5 w-3.5" />
      Mark all {rows.length} as re-airs
    </Button>
  )
}

const guestLabel = (speaker: string | null, guestNumber: number | null) =>
  `${speaker ?? 'Guest'}${guestNumber != null ? ` #${guestNumber}` : ''}`

const reairColumn = dataTableColumns<PossibleReair>()
const possibleReairColumns = reairColumn.columns([
  reairColumn.display({id: 'number', header: 'Guest', cell: ({row}) => <DevotionLink {...row.original} />}),
  reairColumn.display({
    id: 'speaker',
    header: 'Speaker',
    meta: {cellClassName: 'whitespace-nowrap'},
    cell: ({row}) => guestLabel(row.original.guestSpeaker, row.original.guestNumber),
  }),
  reairColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
  reairColumn.display({id: 'scripture', header: 'Scripture', cell: ({row}) => row.original.bibleReference || '—'}),
  reairColumn.display({
    id: 'candidate',
    header: 'Re-air of',
    meta: {cellClassName: 'whitespace-nowrap'},
    cell: ({row}) => {
      const c = row.original.candidate
      return (
        <span className="flex items-center gap-1.5">
          <DevotionLink id={c.id} number={c.number} />
          <span className="text-muted-foreground">
            · {guestLabel(row.original.guestSpeaker, c.guestNumber)} · {fmtDate(c.date)}
          </span>
        </span>
      )
    },
  }),
  reairColumn.display({
    id: 'reason',
    header: 'Why',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => {
      const {reason, candidate, daysLater} = row.original
      if (reason === 'subcode') return `Subcode names #${candidate.number}`
      const gap = `${daysLater} day${daysLater === 1 ? '' : 's'} later`
      return reason === 'same-subcode' ? `Same verse and subcode, ${gap}` : `Same verse, ${gap}`
    },
  }),
  reairColumn.display({
    id: 'actions',
    header: 'Actions',
    meta: {align: 'right', cellClassName: 'text-right'},
    cell: ({row}) => <GuestReairActions row={row.original} />,
  }),
])

const reairIssueColumn = dataTableColumns<Audit['guestReairIssues'][number]>()
const guestReairIssueColumns = reairIssueColumn.columns([
  reairIssueColumn.display({id: 'number', header: 'Guest', cell: ({row}) => <DevotionLink {...row.original} />}),
  reairIssueColumn.display({
    id: 'speaker',
    header: 'Speaker',
    cell: ({row}) => row.original.guestSpeaker ?? '—',
  }),
  reairIssueColumn.display({
    id: 'date',
    header: 'Date',
    meta: {cellClassName: 'text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => fmtDate(row.original.date),
  }),
  reairIssueColumn.display({
    id: 'detail',
    header: 'Problem',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => row.original.detail,
  }),
])

export function DevotionAuditPage() {
  const {data: audit, isLoading} = useQuery({...devotionsQueries.audit(), refetchOnMount: 'always'})

  if (isLoading || !audit) return <PageSpinner />

  const hasIssues = audit.issueCount > 0
  const chainIssueCount = audit.brokenChains.length + audit.chainLineageIssues.length

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      {/* Header */}
      <PageHeader title="Auditing" />

      {/* Summary Card */}
      <Card className={hasIssues ? 'border-amber-500/50' : 'border-green-500/50'}>
        <CardContent className="flex items-center gap-3 py-4">
          {hasIssues ? (
            <AlertTriangle className="h-6 w-6 text-amber-500 shrink-0" />
          ) : (
            <CheckCircle2 className="h-6 w-6 text-green-500 shrink-0" />
          )}
          <div className="flex-1">
            <p className="text-lg font-semibold">
              {hasIssues
                ? `${audit.issueCount} issue${audit.issueCount === 1 ? '' : 's'} found across ${audit.totalDevotions.toLocaleString()} devotions`
                : `No issues found across ${audit.totalDevotions.toLocaleString()} devotions`}
            </p>
            <p className="text-sm text-muted-foreground">
              Numbers #{audit.numberRange.min}&ndash;#{audit.numberRange.max}
            </p>
          </div>
          {chainIssueCount > 0 && <ChainRepairButton />}
        </CardContent>
      </Card>

      {/* Missing Devotion Numbers */}
      <AuditSection title="Missing Devotion Numbers" count={audit.missingNumbers.length}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {audit.missingNumbers.map((n) => (
              <Link
                key={n}
                to="/devotions/missing"
                search={{number: n}}
                className="rounded-md hover:bg-accent transition-colors"
              >
                <Badge variant="outline">#{n}</Badge>
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-4">
            <Link
              to="/devotions/backfill"
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Backfill from YouTube →
            </Link>
            <Link
              to="/devotions/missing"
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Add a missing devotion →
            </Link>
          </div>
        </div>
      </AuditSection>

      {/* Date Gaps */}
      <AuditSection title="Date Gaps" count={audit.missingDates.length}>
        <DataTable data={audit.missingDates} columns={gapColumns} getRowId={(g) => `${g.after}-${g.before}`} />
      </AuditSection>

      {/* Duplicate Dates */}
      <AuditSection title="Duplicate Dates" count={audit.duplicateDates.length}>
        <div className="space-y-3">
          {audit.duplicateDates.map((dup) => (
            <div key={dup.date} className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium">{fmtDate(dup.date)}:</span>
              {dup.devotions.map((d) => (
                <Link
                  key={d.id}
                  to="/devotions/$id"
                  params={{id: String(d.id)}}
                  className="text-primary hover:underline text-sm"
                >
                  <Badge variant="outline">#{String(d.number).padStart(3, '0')}</Badge>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </AuditSection>

      {/* Missing Bible References */}
      <AuditSection title="Missing Bible References" count={audit.noReference.length}>
        <DataTable data={audit.noReference} columns={noReferenceColumns} getRowId={(d) => String(d.id)} />
      </AuditSection>

      {/* Guests Missing Number */}
      <AuditSection title="Guests Missing Number" count={audit.guestsNoNumber.length}>
        <DataTable data={audit.guestsNoNumber} columns={guestsNoNumberColumns} getRowId={(d) => String(d.id)} />
      </AuditSection>

      {/* Guests Missing Speaker */}
      <AuditSection title="Guests Missing Speaker" count={audit.guestsNoSpeaker.length}>
        <DataTable data={audit.guestsNoSpeaker} columns={guestsNoSpeakerColumns} getRowId={(d) => String(d.id)} />
      </AuditSection>

      {/* Broken Revisit Chains */}
      <AuditSection title="Broken Revisit Chains" count={audit.brokenChains.length}>
        <DataTable data={audit.brokenChains} columns={brokenChainColumns} getRowId={(c) => String(c.id)} />
      </AuditSection>

      {/* Chain Lineage Issues */}
      <AuditSection title="Chain Lineage Issues" count={audit.chainLineageIssues.length}>
        <DataTable data={audit.chainLineageIssues} columns={lineageColumns} getRowId={(l) => String(l.id)} />
      </AuditSection>

      {/* Revisits with Mismatched Verses */}
      <AuditSection title="Revisits with Mismatched Verses" count={audit.mismatchedRevisits.length}>
        <DataTable data={audit.mismatchedRevisits} columns={mismatchedColumns} getRowId={(m) => String(m.id)} />
      </AuditSection>

      {/* Possible Guest Re-airs */}
      <AuditSection title="Possible Guest Re-airs" count={audit.possibleGuestReairs.length}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Guest devotionals that look like an earlier one by the same speaker aired again. Marking one keeps its
              guest number and links it to the earlier airing.
            </p>
            {audit.possibleGuestReairs.length > 1 && <LinkAllReairsButton rows={audit.possibleGuestReairs} />}
          </div>
          <DataTable data={audit.possibleGuestReairs} columns={possibleReairColumns} getRowId={(r) => String(r.id)} />
        </div>
      </AuditSection>

      {/* Guest Re-air Problems */}
      <AuditSection title="Guest Re-air Problems" count={audit.guestReairIssues.length}>
        <DataTable data={audit.guestReairIssues} columns={guestReairIssueColumns} getRowId={(r) => String(r.id)} />
      </AuditSection>

      {/* Guest Number Sequence Gaps */}
      <AuditSection
        title="Guest Number Sequence Gaps"
        count={audit.speakerGaps.filter((s) => s.missing.length > 0 || s.duplicates.length > 0).length}
      >
        <div className="space-y-4">
          {audit.speakerGaps.map((sg) => (
            <div key={sg.speaker} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{sg.speaker}</span>
                <span className="text-xs text-muted-foreground">({sg.range})</span>
              </div>
              {sg.missing.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-muted-foreground">Missing:</span>
                  {sg.missing.map((n) => (
                    <Badge key={n} variant="outline" className="text-xs">
                      #{n}
                    </Badge>
                  ))}
                </div>
              )}
              {sg.duplicates.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-muted-foreground">Duplicates:</span>
                  {sg.duplicates.map((n) => (
                    <Badge key={n} variant="destructive" className="text-xs">
                      #{n}
                    </Badge>
                  ))}
                </div>
              )}
              {sg.missing.length === 0 && sg.duplicates.length === 0 && (
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                  <span className="text-xs text-muted-foreground">Sequence complete</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </AuditSection>
    </div>
  )
}

function AuditSection({title, count, children}: {title: string; count: number; children: React.ReactNode}) {
  const hasIssues = count > 0
  const [open, setOpen] = useState(hasIssues)

  return (
    <Card className={!hasIssues ? 'opacity-60' : ''}>
      <CardHeader
        className={`select-none flex flex-row items-center justify-between ${hasIssues ? 'cursor-pointer' : ''}`}
        onClick={() => hasIssues && setOpen((o) => !o)}
      >
        <CardTitle className="flex items-center gap-2">
          {hasIssues ? (
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          )}
          {title}
          <Badge variant={hasIssues ? 'destructive' : 'secondary'} className="ml-1">
            {count}
          </Badge>
        </CardTitle>
        {hasIssues && (open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />)}
      </CardHeader>
      {open && hasIssues && <CardContent>{children}</CardContent>}
    </Card>
  )
}
