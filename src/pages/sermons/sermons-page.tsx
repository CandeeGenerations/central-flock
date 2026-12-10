import {AIProgress} from '@/components/ai-progress'
import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DatePicker} from '@/components/ui/date-time-picker'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Pagination} from '@/components/ui/pagination'
import {PersonPicker} from '@/components/ui/person-picker'
import {SearchInput} from '@/components/ui/search-input'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {useServiceTimes} from '@/hooks/use-service-times'
import {useProgressOperation} from '@/hooks/use-sse'
import {sermonsQueries} from '@/lib/queries/sermons'
import {queryKeys} from '@/lib/query-keys'
import {type SermonListItem, createSermon, deleteSermon} from '@/lib/sermons-api'
import {cn} from '@/lib/utils'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from '@tanstack/react-router'
import {FileText, Plus, Trash2, Upload, X} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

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

  // Remembered between uploads — the same service and speaker week after week.
  const [serviceTimeId, setServiceTimeId] = usePersistedState<number | null>('sermons.new.serviceTimeId', null)
  const [speakerPersonId, setSpeakerPersonId] = usePersistedState<number | null>('sermons.new.speakerPersonId', null)
  const [sermonDate, setSermonDate] = useState(todayIso())
  // Once a filename or a deliberate edit has named the date, picking a service
  // stops overwriting it.
  const [dateLocked, setDateLocked] = useState(false)
  const [title, setTitle] = useState('')
  const [series, setSeries] = useState('')
  const [transcript, setTranscript] = useState('')
  const [fileName, setFileName] = useState('')
  const [dragging, setDragging] = useState(false)

  const {data, isLoading} = useQuery(sermonsQueries.list({q: debouncedSearch || undefined, page, pageSize: PAGE_SIZE}))

  // The shared Service Times cache, so editing a Service Time in Attendance settings reaches this page.
  const serviceTimes = useServiceTimes().active

  // The series list is just the distinct values already on sermons — picking an existing one keeps
  // the spelling consistent, and the "Add …" row covers the first sermon of a new series.
  const {data: seriesOptions} = useQuery(sermonsQueries.series())

  const createMutation = useMutation({
    mutationFn: () =>
      startGenerate(() =>
        createSermon({
          serviceTimeId: serviceTimeId as number,
          sermonDate,
          speakerPersonId: speakerPersonId as number,
          title: title.trim() || undefined,
          series: series.trim() || undefined,
          transcript,
        }),
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({queryKey: queryKeys.sermons})
      if (res.skippedQuotes > 0) {
        toast.success(`Sermon added — ${res.skippedQuotes} quote(s) skipped as unverifiable`)
      } else {
        toast.success('Sermon added')
      }
      setDialogOpen(false)
      setTranscript('')
      setFileName('')
      setTitle('')
      setDateLocked(false)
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
      setTranscript(String(reader.result ?? ''))
      setFileName(file.name)
      const fromName = dateFromFilename(file.name)
      if (fromName) {
        setSermonDate(fromName)
        setDateLocked(true)
      }
    }
    reader.onerror = () => toast.error('Could not read that file')
    reader.readAsText(file)
  }

  // Remembered service + remembered date do not go together: the service is the
  // same every week, the date never is. Opening the dialog re-derives it.
  function dateForService(id: number): string | null {
    const st = serviceTimes.find((s) => s.id === id)
    return st ? lastOccurrenceIso(st.dayOfWeek) : null
  }

  function openNewSermon() {
    setDateLocked(false)
    if (serviceTimeId != null) {
      const d = dateForService(serviceTimeId)
      if (d) setSermonDate(d)
    }
    setDialogOpen(true)
  }

  const canSubmit = serviceTimeId != null && speakerPersonId != null && sermonDate && transcript.trim().length > 0

  if (isLoading && !data) return <PageSpinner />

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">
          Social Content
          {data ? <span className="ml-2 text-base font-normal text-muted-foreground">({data.total})</span> : null}
        </h2>
        <Button onClick={openNewSermon}>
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
        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Speaker</TableHead>
                <TableHead>Series</TableHead>
                <TableHead>Generated</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-12">
                    No sermons yet. Upload a transcript to get started.
                  </TableCell>
                </TableRow>
              ) : (
                (data?.data ?? []).map((s) => (
                  <TableRow
                    key={s.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => navigate({to: '/sermons/social/$id', params: {id: String(s.id)}})}
                  >
                    <TableCell className="whitespace-nowrap">{fmtDate(s.sermonDate)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{s.serviceTimeName}</TableCell>
                    <TableCell className="font-medium">
                      {s.title || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-sm">{s.speaker}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{s.series || '—'}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Badge variant="secondary" className="text-xs">
                          {s.quoteCount} quotes
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {s.reflectionCount} posts
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation()
                          setPendingDelete(s)
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {data && data.total > PAGE_SIZE && (
          <CardContent>
            <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} noun="sermons" />
          </CardContent>
        )}
      </Card>

      <Dialog open={dialogOpen} onOpenChange={(open) => !createMutation.isPending && setDialogOpen(open)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New Sermon</DialogTitle>
            <DialogDescription>
              Upload or paste the transcript. Quotes and posts are generated on save — this takes up to a minute.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Service</Label>
              <Select
                value={serviceTimeId ? String(serviceTimeId) : undefined}
                onValueChange={(v) => {
                  const id = Number(v)
                  setServiceTimeId(id)
                  if (!dateLocked) {
                    const d = dateForService(id)
                    if (d) setSermonDate(d)
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select service…" />
                </SelectTrigger>
                <SelectContent>
                  {serviceTimes.map((st) => (
                    <SelectItem key={st.id} value={String(st.id)}>
                      {st.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <DatePicker
                value={sermonDate}
                onChange={(v) => {
                  setSermonDate(v)
                  setDateLocked(true)
                }}
              />
            </div>
            <div className="space-y-2">
              <Label>Speaker</Label>
              <PersonPicker
                value={speakerPersonId}
                onChange={setSpeakerPersonId}
                placeholder="Select speaker…"
                preachersOnly
              />
            </div>
            <div className="space-y-2">
              <Label>Series (optional)</Label>
              <SearchableSelect
                value={series}
                onValueChange={setSeries}
                options={[
                  {value: '', label: 'No series'},
                  ...(seriesOptions ?? []).map((name) => ({value: name, label: name})),
                ]}
                placeholder="Select or add a series…"
                creatable
                className="w-full"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="sermon-title">Title (optional)</Label>
              <Input id="sermon-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
          </div>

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
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setTranscript('')
                    setFileName('')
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
          </div>

          {genState.isRunning && <AIProgress message={genState.message} progress={genState.progress} />}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button onClick={() => createMutation.mutate()} disabled={!canSubmit || createMutation.isPending}>
              {createMutation.isPending ? 'Generating…' : 'Save & Generate'}
            </Button>
          </DialogFooter>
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
