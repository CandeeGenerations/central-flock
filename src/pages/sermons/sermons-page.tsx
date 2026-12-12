import {AIProgress} from '@/components/ai-progress'
import {ConfirmDialog} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {useServiceTimes} from '@/hooks/use-service-times'
import {useProgressOperation} from '@/hooks/use-sse'
import {sermonsQueries} from '@/lib/queries/sermons'
import {queryKeys} from '@/lib/query-keys'
import {type SermonListItem, createSermon, deleteSermon} from '@/lib/sermons-api'
import {cn} from '@/lib/utils'
import {useSelector} from '@tanstack/react-form'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from '@tanstack/react-router'
import {FileText, Plus, Trash2, Upload, X} from 'lucide-react'
import {useRef, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

const PAGE_SIZE = 25

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})
}

// Recording filenames carry the date the message was preached
// ("sunpm_2026-08-16_18-23-01-trimmed.mp4.txt"). Read it rather than defaulting to the day of
// upload, which is almost never the day it was preached.
function dateFromFilename(name: string): string | null {
  const iso = name.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const us = name.match(/(\d{1,2})[-_.](\d{1,2})[-_.](\d{4})/)
  if (us) return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`
  return null
}

function todayIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

// The most recent date on or before today falling on `dayOfWeek` (0 = Sunday).
// Transcripts are uploaded after the fact — on Monday, "Sunday Evening" means
// yesterday, not next week — so picking a service picks its last occurrence.
function lastOccurrenceIso(dayOfWeek: number): string {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() - dayOfWeek + 7) % 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const column = dataTableColumns<SermonListItem>()

function sermonColumns(onDelete: (sermon: SermonListItem) => void) {
  return column.columns([
    column.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'whitespace-nowrap'},
      cell: ({row}) => fmtDate(row.original.sermonDate),
    }),
    column.display({
      id: 'service',
      header: 'Service',
      meta: {cellClassName: 'text-sm text-muted-foreground'},
      cell: ({row}) => row.original.serviceTimeName,
    }),
    column.display({
      id: 'title',
      header: 'Title',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => row.original.title || <span className="text-muted-foreground">—</span>,
    }),
    column.display({
      id: 'speaker',
      header: 'Speaker',
      meta: {cellClassName: 'text-sm'},
      cell: ({row}) => row.original.speaker,
    }),
    column.display({
      id: 'series',
      header: 'Series',
      meta: {cellClassName: 'text-sm text-muted-foreground'},
      cell: ({row}) => row.original.series || '—',
    }),
    column.display({
      id: 'generated',
      header: 'Generated',
      cell: ({row}) => (
        <div className="flex gap-1">
          <Badge variant="secondary" className="text-xs">
            {row.original.quoteCount} quotes
          </Badge>
          <Badge variant="secondary" className="text-xs">
            {row.original.reflectionCount} posts
          </Badge>
        </div>
      ),
    }),
    column.display({
      id: 'delete',
      header: '',
      meta: {headerClassName: 'w-12', cellClassName: 'text-right', stopRowClick: true},
      cell: ({row}) => (
        <Button variant="ghost" size="icon" onClick={() => onDelete(row.original)}>
          <Trash2 className="h-4 w-4 text-muted-foreground" />
        </Button>
      ),
    }),
  ])
}

export function SermonsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = usePersistedState('sermons.q', '')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = usePersistedState('sermons.page', 1)
  const [pendingDelete, setPendingDelete] = useState<SermonListItem | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  // Mirrors the devotion generators: timed stages, since the Anthropic call is a single request
  // with no server-side progress to report.
  const {state: genState, start: startGenerate} = useProgressOperation(
    [
      {message: 'Reading the transcript\u2026', progress: 8},
      {message: 'Skipping announcements and prayers\u2026', progress: 18},
      {message: 'Pulling quotable lines\u2026', progress: 32},
      {message: 'Still working\u2026', progress: 48},
      {message: 'Writing reflections\u2026', progress: 64},
      {message: 'Collecting scripture references\u2026', progress: 78},
      {message: 'Verifying quotes against the transcript\u2026', progress: 90},
    ],
    5000,
  )

  const {data, isLoading} = useQuery(sermonsQueries.list({q: debouncedSearch || undefined, page, pageSize: PAGE_SIZE}))

  const createMutation = useMutation({
    mutationFn: (input: Parameters<typeof createSermon>[0]) => startGenerate(() => createSermon(input)),
    onSuccess: (res) => {
      queryClient.invalidateQueries({queryKey: queryKeys.sermons})
      if (res.skippedQuotes > 0) {
        toast.success(`Sermon added — ${res.skippedQuotes} quote(s) skipped as unverifiable`)
      } else {
        toast.success('Sermon added')
      }
      setDialogOpen(false)
      navigate({to: '/sermons/social/$id', params: {id: String(res.id)}})
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Generation failed'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteSermon(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.sermons})
      toast.success('Sermon deleted')
      setPendingDelete(null)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  })

  const columns = sermonColumns(setPendingDelete)

  if (isLoading && !data) return <PageSpinner />

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">
          Social Content
          {data ? <span className="ml-2 text-base font-normal text-muted-foreground">({data.total})</span> : null}
        </h2>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4 mr-1" /> New Sermon
        </Button>
      </div>

      <Card size="sm">
        <CardContent>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Filter by title…"
            containerClassName="w-56"
            onClear={() => setSearch('')}
          />
        </CardContent>
        <DataTable
          data={data?.data ?? []}
          columns={columns}
          getRowId={(s) => String(s.id)}
          paging={{page, onPageChange: setPage, pageSize: PAGE_SIZE, total: data?.total ?? 0, noun: 'sermons'}}
          onRowClick={(s) => navigate({to: '/sermons/social/$id', params: {id: String(s.id)}})}
          emptyMessage="No sermons yet. Upload a transcript to get started."
          containerClassName="overflow-x-auto border-t"
        />
      </Card>

      <Dialog open={dialogOpen} onOpenChange={(open) => !createMutation.isPending && setDialogOpen(open)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New Sermon</DialogTitle>
            <DialogDescription>
              Upload or paste the transcript. Quotes and posts are generated on save — this takes up to a minute.
            </DialogDescription>
          </DialogHeader>

          {dialogOpen ? (
            <NewSermonForm
              pending={createMutation.isPending}
              progress={genState.isRunning ? genState : null}
              onCreate={(input) => createMutation.mutateAsync(input).catch(() => {})}
              onCancel={() => setDialogOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete sermon?"
        description={
          pendingDelete
            ? `This permanently removes the transcript and every quote and post generated from ${fmtDate(pendingDelete.sermonDate)}.`
            : undefined
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete.id)}
      />
    </div>
  )
}

const newSermonSchema = z.object({
  serviceTimeId: z.string().min(1, 'Pick a service'),
  sermonDate: z.string().min(1, 'Pick the date'),
  speakerPersonId: z
    .number()
    .nullable()
    .refine((v) => v != null, 'Pick the speaker'),
  series: z.string(),
  title: z.string(),
  transcript: z.string().refine((v) => v.trim().length > 0, 'Add the transcript'),
  fileName: z.string(),
})

/**
 * The New Sermon dialog's form, mounted when the dialog opens. Service and speaker are remembered
 * between uploads; the date follows the service until a filename or an edit names it.
 */
function NewSermonForm({
  pending,
  progress,
  onCreate,
  onCancel,
}: {
  pending: boolean
  progress: {message: string | null; progress: number} | null
  onCreate: (input: Parameters<typeof createSermon>[0]) => Promise<unknown>
  onCancel: () => void
}) {
  // Remembered between uploads — the same service and speaker week after week.
  const [savedServiceTimeId, setSavedServiceTimeId] = usePersistedState<number | null>(
    'sermons.new.serviceTimeId',
    null,
  )
  const [savedSpeakerId, setSavedSpeakerId] = usePersistedState<number | null>('sermons.new.speakerPersonId', null)
  // The shared Service Times cache, so editing a Service Time in Attendance settings reaches this page.
  const serviceTimes = useServiceTimes().active
  // The series list is just the distinct values already on sermons — picking an existing one keeps
  // the spelling consistent, and the "Add …" row covers the first sermon of a new series.
  const {data: seriesOptions} = useQuery(sermonsQueries.series())
  // Once a filename or a deliberate edit has named the date, picking a service stops overwriting it.
  const [dateLocked, setDateLocked] = useState(false)
  const [dragging, setDragging] = useState(false)
  // Set while this form moves the date itself, so only a person's edit locks it.
  const movingDate = useRef(false)
  const moveDate = (date: string) => {
    movingDate.current = true
    form.setFieldValue('sermonDate', date)
    movingDate.current = false
  }

  // Remembered service + remembered date do not go together: the service is the
  // same every week, the date never is. Opening the dialog re-derives it.
  const dateForService = (id: number): string | null => {
    const st = serviceTimes.find((x) => x.id === id)
    return st ? lastOccurrenceIso(st.dayOfWeek) : null
  }

  const form = useAppForm({
    defaultValues: {
      serviceTimeId: savedServiceTimeId != null ? String(savedServiceTimeId) : '',
      sermonDate: (savedServiceTimeId != null && dateForService(savedServiceTimeId)) || todayIso(),
      speakerPersonId: savedSpeakerId,
      series: '',
      title: '',
      transcript: '',
      fileName: '',
    } as z.input<typeof newSermonSchema>,
    validators: {onChange: newSermonSchema},
    onSubmit: ({value}) =>
      onCreate({
        serviceTimeId: Number(value.serviceTimeId),
        sermonDate: value.sermonDate,
        speakerPersonId: value.speakerPersonId as number,
        title: value.title.trim() || undefined,
        series: value.series.trim() || undefined,
        transcript: value.transcript,
      }),
  })
  const transcript = useSelector(form.store, (st) => st.values.transcript)
  const fileName = useSelector(form.store, (st) => st.values.fileName)

  // The transcript is read here and sent to the server on save — it is never rendered into the
  // dialog. 40 KB of unbroken ASR in a textarea is unreadable and invites accidental edits.
  function handleFile(file: File | undefined) {
    if (!file) return
    if (file.type && file.type !== 'text/plain' && !file.name.toLowerCase().endsWith('.txt')) {
      toast.error('Transcripts must be plain .txt files')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      form.setFieldValue('transcript', String(reader.result ?? ''))
      form.setFieldValue('fileName', file.name)
      const fromName = dateFromFilename(file.name)
      if (fromName) {
        form.setFieldValue('sermonDate', fromName)
        setDateLocked(true)
      }
    }
    reader.onerror = () => toast.error('Could not read that file')
    reader.readAsText(file)
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField
          name="serviceTimeId"
          listeners={{
            onChange: ({value}) => {
              if (!value) return
              const id = Number(value)
              setSavedServiceTimeId(id)
              if (!dateLocked) {
                const d = dateForService(id)
                if (d) moveDate(d)
              }
            },
          }}
        >
          {(f) => (
            <f.SelectField
              label="Service"
              searchable={false}
              placeholder="Select service…"
              options={serviceTimes.map((st) => ({value: String(st.id), label: st.name}))}
              className="w-full"
            />
          )}
        </form.AppField>
        <form.AppField name="sermonDate" listeners={{onChange: () => !movingDate.current && setDateLocked(true)}}>
          {(f) => <f.DateField label="Date" />}
        </form.AppField>
        <form.AppField name="speakerPersonId" listeners={{onChange: ({value}) => setSavedSpeakerId(value)}}>
          {(f) => <f.PersonField label="Speaker" placeholder="Select speaker…" preachersOnly />}
        </form.AppField>
        <form.AppField name="series">
          {(f) => (
            <f.SelectField
              label="Series (optional)"
              options={[
                {value: '', label: 'No series'},
                ...(seriesOptions ?? []).map((name) => ({value: name, label: name})),
              ]}
              placeholder="Select or add a series…"
              creatable
              className="w-full"
            />
          )}
        </form.AppField>
        <div className="sm:col-span-2">
          <form.AppField name="title">
            {(f) => <f.TextField id="sermon-title" label="Title (optional)" />}
          </form.AppField>
        </div>
      </div>

      <form.Field name="transcript">
        {(f) => (
          <div className="space-y-2">
            <Label>Transcript</Label>
            {fileName ? (
              <div className="flex items-center gap-3 rounded-md border p-3">
                <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{fileName}</p>
                  <p className="text-xs text-muted-foreground">
                    {transcript.trim().split(/\s+/).length.toLocaleString()} words
                    {dateFromFilename(fileName) ? ' · date read from filename' : ''}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove transcript"
                  onClick={() => {
                    form.setFieldValue('transcript', '')
                    form.setFieldValue('fileName', '')
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-1 rounded-md border border-dashed p-6 text-center transition-colors',
                  dragging ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                )}
                onDragEnter={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragOver={(e) => {
                  // Without preventDefault on dragover the browser refuses the drop entirely.
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'copy'
                  setDragging(true)
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
                  setDragging(false)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  handleFile(e.dataTransfer.files?.[0])
                }}
              >
                <Upload className="h-5 w-5 text-muted-foreground" />
                <span className="text-sm font-medium">Choose a .txt transcript</span>
                <span className="text-xs text-muted-foreground">
                  or drop it here — the file's text is saved with the sermon
                </span>
                <input
                  type="file"
                  accept=".txt,text/plain"
                  className="hidden"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
              </label>
            )}
            {f.form.state.submissionAttempts > 0 && !transcript.trim() ? (
              <p role="alert" className="text-destructive text-xs">
                Add the transcript
              </p>
            ) : null}
          </div>
        )}
      </form.Field>

      {progress && <AIProgress message={progress.message} progress={progress.progress} />}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton pendingLabel="Generating…">Save &amp; Generate</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
