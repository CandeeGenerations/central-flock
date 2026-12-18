import {useConfirm} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {ScaledPage} from '@/components/print/scaled-page'
import {DocumentHeader, SettingsAction} from '@/components/schedule/document-header'
import {RollRowOverlay} from '@/components/sunday-school-roll/roll-row-overlay'
import {RollSheetPage} from '@/components/sunday-school-roll/roll-sheet-page'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {PageSpinner} from '@/components/ui/spinner'
import {UnsavedChangesDialog} from '@/components/unsaved-changes-dialog'
import {useFormUnsavedChanges} from '@/hooks/use-form-unsaved-changes'
import {exportFixedPagePdf} from '@/lib/fixed-page-pdf'
import {schedulesQueries} from '@/lib/queries/schedules'
import {sundaySchoolRollQueries} from '@/lib/queries/sunday-school'
import type {SchedulesSettings} from '@/lib/schedules-api'
import {
  type RollSheet,
  type SundaySchoolRoll,
  deleteSundaySchoolRoll,
  saveRollSheets,
  sundaySchoolRollKeys,
  updateSundaySchoolRoll,
} from '@/lib/sunday-school-roll-api'
import {
  type Quarter,
  ROLL_ROW_COUNT,
  quarterOrdinal,
  quarterTitleLabel,
  scholarCount,
  scholarLines,
  sheetPageCount,
  sortScholars,
  sundaysInQuarter,
} from '@/lib/sunday-school-roll-core'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {AlertTriangle, ArrowDown, ArrowUp, ArrowUpAZ, Plus, Save, Trash2} from 'lucide-react'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

type SheetDraft = {label: string; scholars: string}

const toDraft = (sheets: RollSheet[]): SheetDraft[] => sheets.map((s) => ({label: s.label, scholars: s.scholars}))

/** Row index -> text, for the rows one printed page covers. */
function rowsForOverlay(scholars: string, page: number): Record<number, string> {
  const lines = scholarLines(scholars)
  const out: Record<number, string> = {}
  for (let i = 0; i < ROLL_ROW_COUNT; i++) {
    const row = page * ROLL_ROW_COUNT + i
    out[row] = lines[row] ?? ''
  }
  return out
}

/** Write one row back into the roster, growing the line list to reach it. */
function withRow(scholars: string, row: number, value: string): string {
  const lines = scholarLines(scholars)
  while (lines.length <= row) lines.push('')
  lines[row] = value
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop()
  return lines.join('\n')
}

const routeApi = getRouteApi('/_app/schedules/sunday-school-rolls/$id')

export function RollViewPage() {
  const {id} = routeApi.useParams()
  const rollId = Number(id)

  const {data: roll, isLoading} = useQuery({
    ...sundaySchoolRollQueries.detail(rollId),
    enabled: Number.isFinite(rollId),
  })
  const {data: settings} = useQuery(schedulesQueries.settings())

  if (isLoading || !roll || !settings) return <PageSpinner />
  return <RollEditor rollId={rollId} roll={roll} settings={settings} />
}

function RollEditor({rollId, roll, settings}: {rollId: number; roll: SundaySchoolRoll; settings: SchedulesSettings}) {
  const {confirm, dialog: confirmDialog} = useConfirm()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [exporting, setExporting] = useState(false)
  const [focus, setFocus] = useState<{sheet: number; row: number} | null>(null)
  // One ref per printed page, in PDF order. Rebuilt every render.
  const pageRefs = useRef<(HTMLDivElement | null)[]>([])

  // The working copy. Its defaults are the server copy, so the page counts as unsaved while they differ.
  const form = useAppForm({defaultValues: {sheets: toDraft(roll.sheets)}})
  // The previews and the PDF follow every keystroke, so this page re-renders with the sheets.
  const drafts = useSelector(form.store, (s) => s.values.sheets)

  // Reseed whenever the server row changes (after a save, or a change made elsewhere). Same pattern
  // as the Music Schedule service editor.
  useEffect(() => {
    form.reset({sheets: toDraft(roll.sheets)})
  }, [form, roll])

  const save = useMutation({
    mutationFn: (sheets: SheetDraft[]) => saveRollSheets(rollId, sheets),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: sundaySchoolRollKeys.all})
      toast.success('Saved')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to save'),
  })

  const patch = useMutation({
    mutationFn: (body: {status?: 'draft' | 'final'}) => updateSundaySchoolRoll(rollId, body),
    onSuccess: () => queryClient.invalidateQueries({queryKey: sundaySchoolRollKeys.all}),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to update'),
  })

  const remove = useMutation({
    mutationFn: () => deleteSundaySchoolRoll(rollId),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: sundaySchoolRollKeys.all})
      navigate({to: '/schedules/sunday-school-rolls'})
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to delete'),
  })

  const {dirty, blocker} = useFormUnsavedChanges(form, {sheets: toDraft(roll.sheets)})

  const quarter = roll.quarter as Quarter
  const dates = sundaysInQuarter(roll.year, quarter)
  const titlePrefix = settings.sundaySchoolRoll.titlePrefix
  const locked = roll.status === 'final'
  const label = quarterTitleLabel(roll.year, quarter)

  const patchSheet = (i: number, next: Partial<SheetDraft>) =>
    form.setFieldValue('sheets', (prev) => prev.map((s, j) => (j === i ? {...s, ...next} : s)))

  const moveSheet = (i: number, delta: number) => {
    const target = i + delta
    if (target >= 0 && target < drafts.length) form.swapFieldValues('sheets', i, target)
  }

  // Flat list of every printed page, in PDF order. A sheet contributes more
  // than one only when its roster outgrows the grid.
  const printedPages = drafts.flatMap((sheet, sheetIndex) =>
    Array.from({length: sheetPageCount(sheet.scholars)}, (_, page) => ({sheet, sheetIndex, page})),
  )
  const registerPage = (index: number) => (node: HTMLDivElement | null) => {
    pageRefs.current[index] = node
  }
  const overflowing = drafts.filter((s) => sheetPageCount(s.scholars) > 1)

  return (
    <div className="space-y-6 p-4 md:p-8">
      {confirmDialog}
      <UnsavedChangesDialog blocker={blocker} onSave={() => save.mutateAsync(drafts)} what="your edits to this roll" />

      <DocumentHeader
        onBack={() => navigate({to: '/schedules/sunday-school-rolls'})}
        title={label}
        status={roll.status}
        onFinalize={() => patch.mutate({status: 'final'})}
        onReopen={() => patch.mutate({status: 'draft'})}
        statusPending={patch.isPending}
        exporting={exporting}
        actions={
          <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate(drafts)}>
            <Save className="mr-1 h-4 w-4" />
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        }
        downloads={[
          {
            label: 'PDF',
            onSelect: async () => {
              const nodes = pageRefs.current.slice(0, printedPages.length).filter((n): n is HTMLDivElement => !!n)
              if (nodes.length !== printedPages.length) return
              setExporting(true)
              try {
                await exportFixedPagePdf(
                  nodes,
                  `Sunday School Roll - ${quarterOrdinal(quarter)} Quarter - ${roll.year}`,
                  'landscape',
                )
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Export failed')
              } finally {
                setExporting(false)
              }
            },
          },
        ]}
        settings={(close) => (
          <SettingsAction
            icon={<Trash2 />}
            destructive
            onClick={() => {
              close()
              confirm({
                title: `Delete the ${label} roll?`,
                description: 'This cannot be undone.',
                confirmLabel: 'Delete',
                onConfirm: () => remove.mutate(),
              })
            }}
          >
            Delete this roll
          </SettingsAction>
        )}
      />

      {/* Sheet index — jump between the sheets without scrolling five pages. */}
      <div className="bg-background/95 sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b py-3 text-sm backdrop-blur">
        {drafts.map((s, i) => (
          <a
            key={i}
            href={`#roll-sheet-${i}`}
            className="hover:bg-muted rounded px-2 py-1"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById(`roll-sheet-${i}`)?.scrollIntoView({behavior: 'smooth', block: 'start'})
            }}
          >
            {s.label || `Sheet ${i + 1}`}
            <span className="text-muted-foreground ml-1">({scholarCount(s.scholars)})</span>
          </a>
        ))}
        <span className="text-muted-foreground ml-auto">
          {printedPages.length} page{printedPages.length === 1 ? '' : 's'} · {dates.length} Sundays
        </span>
        {!locked && (
          <Button size="sm" variant="outline" onClick={() => form.pushFieldValue('sheets', {label: '', scholars: ''})}>
            <Plus className="mr-1 h-4 w-4" />
            Add sheet
          </Button>
        )}
      </div>

      {overflowing.length > 0 && (
        <div className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            {overflowing.map((s) => (
              <div key={s.label}>
                <strong>{s.label || 'Untitled sheet'}</strong> has {scholarCount(s.scholars)} names — more than the{' '}
                {ROLL_ROW_COUNT} rows on a sheet, so it prints on {sheetPageCount(s.scholars)} pages.
              </div>
            ))}
            <div className="mt-1">The PDF will be {printedPages.length} pages. Split the class to keep it to one.</div>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[1400px] space-y-8">
        {drafts.map((sheet, sheetIndex) => (
          <Card key={sheetIndex} id={`roll-sheet-${sheetIndex}`} className="scroll-mt-20 gap-0 overflow-hidden py-0">
            <div className="flex flex-wrap items-center gap-2 border-b px-6 py-4">
              <Input
                value={sheet.label}
                disabled={locked}
                placeholder="Class — e.g. 3 yrs - Kindergarten"
                className="max-w-xs"
                onChange={(e) => patchSheet(sheetIndex, {label: e.target.value})}
              />
              <span className="text-muted-foreground text-sm">{scholarCount(sheet.scholars)} names</span>
              {!locked && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => patchSheet(sheetIndex, {scholars: sortScholars(sheet.scholars)})}
                  >
                    <ArrowUpAZ className="mr-1 h-4 w-4" />
                    Sort A–Z
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={sheetIndex === 0}
                    onClick={() => moveSheet(sheetIndex, -1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={sheetIndex === drafts.length - 1}
                    onClick={() => moveSheet(sheetIndex, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => {
                      confirm({
                        title: `Remove the "${sheet.label || 'untitled'}" sheet from this roll?`,
                        confirmLabel: 'Remove',
                        onConfirm: () => form.removeFieldValue('sheets', sheetIndex),
                      })
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>

            <CardContent className="space-y-6 p-6 md:p-8">
              {Array.from({length: sheetPageCount(sheet.scholars)}, (_, page) => {
                const flatIndex = printedPages.findIndex((p) => p.sheetIndex === sheetIndex && p.page === page)
                return (
                  <RollPage
                    key={page}
                    registerPage={registerPage(flatIndex)}
                    titlePrefix={titlePrefix}
                    year={roll.year}
                    quarter={quarter}
                    sheet={sheet}
                    page={page}
                    dates={dates}
                    logoPath={settings.logoPath}
                    locked={locked}
                    focusRow={focus?.sheet === sheetIndex ? focus.row : null}
                    onFocusRow={(row) => setFocus(row == null ? null : {sheet: sheetIndex, row})}
                    onRowChange={(row, value) =>
                      patchSheet(sheetIndex, {scholars: withRow(sheet.scholars, row, value)})
                    }
                  />
                )
              })}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

/** One printed page plus, when editing, the inputs laid over its Name column. */
function RollPage({
  registerPage,
  titlePrefix,
  year,
  quarter,
  sheet,
  page,
  dates,
  logoPath,
  locked,
  focusRow,
  onFocusRow,
  onRowChange,
}: {
  /** Hands this page's node to the parent, in PDF order, for the export. */
  registerPage: (node: HTMLDivElement | null) => void
  titlePrefix: string
  year: number
  quarter: Quarter
  sheet: SheetDraft
  page: number
  dates: string[]
  logoPath: string | null
  locked: boolean
  focusRow: number | null
  onFocusRow: (row: number | null) => void
  onRowChange: (row: number, value: string) => void
}) {
  const localRef = useRef<HTMLDivElement>(null)

  return (
    <ScaledPage zoom="fit" orientation="landscape">
      <div className="relative">
        <RollSheetPage
          ref={(node) => {
            localRef.current = node
            registerPage(node)
          }}
          titlePrefix={titlePrefix}
          year={year}
          quarter={quarter}
          label={sheet.label}
          scholars={sheet.scholars}
          dates={dates}
          logoPath={logoPath}
          page={page}
        />
        {!locked && (
          <RollRowOverlay
            pageRef={localRef}
            rows={rowsForOverlay(sheet.scholars, page)}
            onChange={onRowChange}
            focusRow={focusRow}
            onFocusRow={onFocusRow}
            deps={`${dates.length}:${sheet.scholars}`}
          />
        )}
      </div>
    </ScaledPage>
  )
}
