import {AIProgress} from '@/components/ai-progress'
import {ConfirmDialog} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {ReflectionCard} from '@/components/sermons/reflection-card'
import {SocialQuoteCard} from '@/components/sermons/social-quote-card'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {PageSpinner} from '@/components/ui/spinner'
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {useServiceTimes} from '@/hooks/use-service-times'
import {useProgressOperation} from '@/hooks/use-sse'
import {sermonsQueries} from '@/lib/queries/sermons'
import {queryKeys} from '@/lib/query-keys'
import {type SermonDetail, regenerateSermon, updateSermon} from '@/lib/sermons-api'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {ArrowLeft, Pencil, RefreshCw} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

const routeApi = getRouteApi('/_app/sermons/social/$id')

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function SermonDetailPage() {
  const {id} = routeApi.useParams()
  const sermonId = Number(id)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const {data: sermon, isLoading} = useQuery({...sermonsQueries.detail(sermonId), enabled: Number.isFinite(sermonId)})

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

  const regenerateMutation = useMutation({
    mutationFn: () => startGenerate(() => regenerateSermon(sermonId)),
    onSuccess: (res) => {
      queryClient.invalidateQueries({queryKey: queryKeys.sermons})
      toast.success(res.skippedQuotes > 0 ? `Regenerated — ${res.skippedQuotes} quote(s) skipped` : 'Regenerated')
      setConfirmRegenerate(false)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Regeneration failed'),
  })

  if (isLoading) return <PageSpinner />
  if (!sermon) return <div className="p-6 text-muted-foreground">Sermon not found.</div>

  const unusedQuotes = sermon.quotes.filter((q) => !q.used).length
  const unusedReflections = sermon.reflections.filter((r) => !r.used).length

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate({to: '/sermons/social'})}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Social Content
          </Button>
          <h2 className="text-2xl font-bold">{sermon.title || fmtDate(sermon.sermonDate)}</h2>
          <p className="text-sm text-muted-foreground">
            {sermon.serviceTimeName} · {fmtDate(sermon.sermonDate)} · {sermon.speaker}
            {sermon.series ? ` · ${sermon.series}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4 mr-1" /> Edit
          </Button>
          <Button variant="outline" onClick={() => setConfirmRegenerate(true)} disabled={regenerateMutation.isPending}>
            <RefreshCw className="h-4 w-4 mr-1" />
            {regenerateMutation.isPending ? 'Regenerating…' : 'Regenerate'}
          </Button>
        </div>
      </div>

      {genState.isRunning && (
        <Card size="sm">
          <CardContent>
            <AIProgress message={genState.message} progress={genState.progress} />
          </CardContent>
        </Card>
      )}

      {sermon.bigIdea && (
        <Card size="sm">
          <CardContent className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Big Idea</p>
            <p className="text-lg leading-snug">{sermon.bigIdea}</p>
          </CardContent>
        </Card>
      )}

      {sermon.scriptures.length > 0 && (
        <Card size="sm">
          <CardContent className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Scriptures preached</p>
            <div className="flex flex-wrap gap-1.5">
              {sermon.scriptures.map((s) => (
                <a
                  key={s.id}
                  href={`https://www.biblegateway.com/passage/?search=${encodeURIComponent(s.reference)}&version=AKJV`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Badge variant="outline" className="text-xs hover:bg-muted">
                    {s.reference}
                  </Badge>
                </a>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="quotes">
        <TabsList>
          <TabsTrigger value="quotes">
            Quotes ({unusedQuotes}/{sermon.quotes.length})
          </TabsTrigger>
          <TabsTrigger value="reflections">
            Posts ({unusedReflections}/{sermon.reflections.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="quotes" className="space-y-3 pt-3">
          {sermon.quotes.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground">No quotes were generated for this sermon.</p>
          ) : (
            sermon.quotes.map((q) => <SocialQuoteCard key={q.id} sermonId={sermonId} quote={q} />)
          )}
        </TabsContent>

        <TabsContent value="reflections" className="space-y-3 pt-3">
          {sermon.reflections.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground">No posts were generated for this sermon.</p>
          ) : (
            sermon.reflections.map((r) => <ReflectionCard key={r.id} sermonId={sermonId} reflection={r} />)
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit sermon</DialogTitle>
          </DialogHeader>
          {editOpen ? <EditSermonForm sermon={sermon} onDone={() => setEditOpen(false)} /> : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmRegenerate}
        onOpenChange={setConfirmRegenerate}
        title="Regenerate from this transcript?"
        description="Every quote and post below is deleted and generated again — including your edits and what you've marked used."
        confirmLabel="Regenerate"
        variant="destructive"
        loading={regenerateMutation.isPending}
        onConfirm={() => regenerateMutation.mutate()}
      />
    </div>
  )
}

const editSermonSchema = z.object({
  serviceTimeId: z.string().min(1, 'Pick a service'),
  sermonDate: z.string().min(1, 'Pick the date'),
  speakerPersonId: z
    .number()
    .nullable()
    .refine((v) => v != null, 'Pick the speaker'),
  title: z.string(),
  series: z.string(),
})

/** The Edit sermon dialog's form, mounted when the dialog opens so it starts from the sermon. */
function EditSermonForm({sermon, onDone}: {sermon: SermonDetail; onDone: () => void}) {
  const queryClient = useQueryClient()
  // The shared Service Times cache, so editing a Service Time in Attendance settings reaches this page.
  const serviceTimes = useServiceTimes().active
  const {data: seriesOptions} = useQuery(sermonsQueries.series())

  const editMutation = useMutation({
    mutationFn: (v: z.infer<typeof editSermonSchema>) =>
      updateSermon(sermon.id, {
        serviceTimeId: v.serviceTimeId ? Number(v.serviceTimeId) : undefined,
        sermonDate: v.sermonDate || undefined,
        speakerPersonId: v.speakerPersonId ?? undefined,
        title: v.title,
        series: v.series,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.sermons})
      toast.success('Sermon updated')
      onDone()
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed'),
  })

  const form = useAppForm({
    defaultValues: {
      serviceTimeId: sermon.serviceTimeId ? String(sermon.serviceTimeId) : '',
      sermonDate: sermon.sermonDate,
      speakerPersonId: sermon.speakerPersonId,
      title: sermon.title ?? '',
      series: sermon.series ?? '',
    } as z.input<typeof editSermonSchema>,
    validators: {onChange: editSermonSchema},
    onSubmit: ({value}) => editMutation.mutateAsync(editSermonSchema.parse(value)).catch(() => {}),
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField name="serviceTimeId">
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
        <form.AppField name="sermonDate">{(f) => <f.DateField label="Date preached" />}</form.AppField>
        <form.AppField name="speakerPersonId">{(f) => <f.PersonField label="Speaker" preachersOnly />}</form.AppField>
        <form.AppField name="series">
          {(f) => (
            <f.SelectField
              label="Series"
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
          <form.AppField name="title">{(f) => <f.TextField id="edit-title" label="Title" />}</form.AppField>
        </div>
      </div>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton>Save</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
