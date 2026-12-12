import {ConfirmDialog} from '@/components/confirm-dialog'
import {ScriptureFindings} from '@/components/devotions/scripture-findings'
import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner, Spinner} from '@/components/ui/spinner'
import {formatDate} from '@/lib/date'
import {
  type BlockCheck,
  type DevotionalBlock,
  type GwendolynDevotional,
  type GwendolynDevotionalInput,
  type GwendolynStatus,
  buildBlockText,
  buildCopyContent,
  buildCopyTitle,
  deleteGwendolynDevotional,
  regenerateGwendolynHashtags,
  scheduleGwendolynMessage,
  updateGwendolynDevotional,
  updateGwendolynStatus,
} from '@/lib/gwendolyn-devotion-api'
import {gwendolynDevotionsQueries} from '@/lib/queries/gwendolyn-devotions'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {ArrowLeft, Copy, Edit, MessageSquare, Trash2} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

import {GwendolynDevotionalForm} from './gwendolyn-devotional-form'

const STATUS_OPTIONS: {value: GwendolynStatus; label: string}[] = [
  {value: 'received', label: 'Received'},
  {value: 'producing', label: 'Producing'},
  {value: 'waiting_for_approval', label: 'Waiting for Approval'},
  {value: 'ready_to_upload', label: 'Ready to Upload'},
  {value: 'done', label: 'Done'},
]

function BlockView({block, check}: {block: DevotionalBlock; check?: BlockCheck | null}) {
  const copy = () => {
    navigator.clipboard.writeText(buildBlockText(block)).then(() => toast.success('Copied'))
  }

  return (
    <div className="flex gap-3 items-start group">
      <span className="text-muted-foreground text-lg mt-0.5 shrink-0">{block.type === 'point' ? '📚' : '📖'}</span>
      <div className="flex-1 space-y-0.5">
        {block.type === 'scripture' ? (
          <>
            <p className="italic">"{block.text}"</p>
            {block.reference && <p className="text-sm text-muted-foreground font-medium">{block.reference}</p>}
            {check !== undefined && (
              <div className="pt-1.5">
                <ScriptureFindings check={check ?? undefined} />
              </div>
            )}
          </>
        ) : (
          <p>{block.text}</p>
        )}
      </div>
      <button
        onClick={copy}
        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-muted text-muted-foreground cursor-pointer shrink-0 transition-opacity"
        title="Copy this block"
      >
        <Copy className="h-4 w-4" />
      </button>
    </div>
  )
}

const routeApi = getRouteApi('/_app/devotions/gwendolyn/$id')

export function GwendolynDetailPage() {
  const {id} = routeApi.useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState(false)

  const {data: devotional, isLoading} = useQuery({
    ...gwendolynDevotionsQueries.detail(id ?? 0),
    enabled: !!id,
  })

  const updateMutation = useMutation({
    mutationFn: (data: Partial<GwendolynDevotionalInput>) => updateGwendolynDevotional(Number(id), data),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.gwendolynDevotional(Number(id))})
      qc.invalidateQueries({queryKey: queryKeys.gwendolynDevotions()})
      setEditing(false)
      toast.success('Saved')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  })

  const statusMutation = useMutation({
    mutationFn: (status: GwendolynStatus) => updateGwendolynStatus(Number(id), status),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.gwendolynDevotional(Number(id)), (old: GwendolynDevotional | undefined) =>
        old ? {...old, ...updated} : updated,
      )
      qc.invalidateQueries({queryKey: queryKeys.gwendolynDevotions()})
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Status update failed')
      qc.invalidateQueries({queryKey: queryKeys.gwendolynDevotional(Number(id))})
    },
  })

  const regenMutation = useMutation({
    mutationFn: () => regenerateGwendolynHashtags(Number(id)),
    onSuccess: ({hashtags}) => {
      qc.setQueryData(queryKeys.gwendolynDevotional(Number(id)), (old: GwendolynDevotional | undefined) =>
        old ? {...old, hashtags} : old,
      )
      toast.success('Hashtags regenerated')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Regenerate failed'),
  })

  const scheduleMutation = useMutation({
    mutationFn: (data: {scheduledAt: string; content?: string}) => scheduleGwendolynMessage(Number(id), data),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.messages()})
      setScheduleOpen(false)
      toast.success('Message scheduled')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Schedule failed'),
  })

  const devoUrl = useMemo(() => {
    if (!devotional) return ''
    const [y, m, d] = devotional.date.split('-')
    return `https://cbcwoodbridge-social.s3.us-east-1.amazonaws.com/${y}/${m}/devo-reels-${y}${m}${d}.mp4`
  }, [devotional])

  const openScheduleDialog = () => {
    setScheduleOpen(true)
  }

  const deleteMutation = useMutation({
    mutationFn: () => deleteGwendolynDevotional(Number(id)),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.gwendolynDevotions()})
      navigate({to: '/devotions/gwendolyn'})
      toast.success('Deleted')
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  })

  if (isLoading) return <PageSpinner />
  if (!devotional) return <div className="p-6 text-muted-foreground">Devotional not found</div>

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`))
  }

  if (editing) {
    return (
      <div className="p-4 md:p-6 max-w-3xl space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setEditing(false)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold">Edit Devotional</h1>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <GwendolynDevotionalForm
              initial={{
                title: devotional.title,
                date: devotional.date,
                blocks: devotional.blocks,
                hashtags: devotional.hashtags,
                status: devotional.status,
              }}
              initialChecks={devotional.checks}
              onSubmit={(data) => updateMutation.mutate(data)}
              onCancel={() => setEditing(false)}
              submitLabel="Save"
              submitting={updateMutation.isPending}
              showStatus
              onRegenerateHashtags={() => regenMutation.mutate()}
              regenerating={regenMutation.isPending}
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate({to: '/devotions/gwendolyn'})}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="space-y-0.5">
          <h1 className="text-2xl font-bold">{devotional.title}</h1>
          <p className="text-muted-foreground text-sm">{formatDate(devotional.date)}</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0 max-w-3xl space-y-6">
          {/* Content card */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <Select value={devotional.status} onValueChange={(v) => statusMutation.mutate(v as GwendolynStatus)}>
                <SelectTrigger className="w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex gap-2 flex-wrap shrink-0">
                <Button variant="outline" size="sm" onClick={() => copy(buildCopyTitle(devotional), 'Title')}>
                  <Copy className="h-4 w-4 mr-1" />
                  Copy title
                </Button>
                <Button variant="outline" size="sm" onClick={() => copy(buildCopyContent(devotional), 'Full post')}>
                  <Copy className="h-4 w-4 mr-1" />
                  Copy full + hashtags
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {devotional.blocks.map((block, i) => (
                <BlockView key={i} block={block} check={devotional.checks?.[i]} />
              ))}
              <p className="italic text-muted-foreground text-sm pl-8">— Passing the truth along</p>
            </CardContent>
          </Card>

          {devotional.correctionNote && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle>Suggested note to Gwendolyn</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    The open findings' fixes, as she would see them — check with her before editing. Dismissing a
                    finding drops its line. Nothing is sent.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => copy(devotional.correctionNote!, 'Note')}
                  className="shrink-0"
                >
                  <Copy className="h-4 w-4 mr-1" />
                  Copy
                </Button>
              </CardHeader>
              <CardContent>
                <p className="text-sm whitespace-pre-wrap">{devotional.correctionNote}</p>
              </CardContent>
            </Card>
          )}

          {/* Hashtags card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle>Hashtags</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => regenMutation.mutate()}
                disabled={regenMutation.isPending}
              >
                {regenMutation.isPending ? <Spinner size="sm" className="mr-1" /> : null}
                Regenerate
              </Button>
            </CardHeader>
            <CardContent>
              <p className="text-sm break-words">
                <span className="font-medium">#Faith #God #Prayer</span> {devotional.hashtags}
              </p>
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex items-center justify-between">
            <Button variant="destructive" size="sm" onClick={() => setShowDelete(true)}>
              <Trash2 className="h-4 w-4 mr-1" />
              Delete
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={openScheduleDialog}>
                <MessageSquare className="h-4 w-4 mr-1" />
                Schedule text
              </Button>
              <Button size="sm" onClick={() => setEditing(true)}>
                <Edit className="h-4 w-4 mr-1" />
                Edit
              </Button>
            </div>
          </div>
        </div>

        {/* Production instructions sidebar */}
        <aside className="lg:w-72 lg:shrink-0">
          <div className="lg:sticky lg:top-6">
            <Card>
              <CardHeader>
                <CardTitle>Production Instructions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5 text-sm">
                <section className="space-y-2">
                  <h3 className="font-semibold text-base">Music</h3>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Fade in: 1s</li>
                    <li>Fade out: 2s</li>
                  </ul>
                </section>
                <section className="space-y-2">
                  <h3 className="font-semibold text-base">Footage</h3>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Scale to 320%</li>
                    <li>Cut at the beginning of the text.</li>
                    <li>Cut at the end of the text.</li>
                    <li>
                      Middle section:
                      <ul className="list-[circle] pl-5 mt-1 space-y-1">
                        <li>Blur: 50%</li>
                        <li>Opacity: 50%</li>
                        <li>Vignette: 30</li>
                      </ul>
                    </li>
                    <li>
                      Blur Transition
                      <ul className="list-[circle] pl-5 mt-1 space-y-1">
                        <li>Beginning: Max (0.7s)</li>
                        <li>End: 1s</li>
                      </ul>
                    </li>
                  </ul>
                </section>
              </CardContent>
            </Card>
          </div>
        </aside>
      </div>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule text to Gwendolyn</DialogTitle>
          </DialogHeader>
          {scheduleOpen && devotional ? (
            <ScheduleMessageForm
              // Defaults to the devotional's date at 8 AM local, with the reel link as the text
              defaultWhen={`${devotional.date}T08:00`}
              devoUrl={devoUrl}
              onCancel={() => setScheduleOpen(false)}
              onSchedule={(when, content) =>
                scheduleMutation.mutateAsync({
                  scheduledAt: new Date(when).toISOString(),
                  content: content || undefined,
                })
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={showDelete}
        onOpenChange={setShowDelete}
        title="Delete devotional?"
        description="This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => deleteMutation.mutate()}
        loading={deleteMutation.isPending}
      />
    </div>
  )
}

const scheduleSchema = z.object({
  when: z
    .string()
    .min(1, 'Pick when to send it')
    .refine((v) => !v || new Date(v).getTime() > Date.now(), 'Pick a time in the future'),
  content: z.string(),
})

function ScheduleMessageForm({
  defaultWhen,
  devoUrl,
  onCancel,
  onSchedule,
}: {
  defaultWhen: string
  devoUrl: string
  onCancel: () => void
  onSchedule: (when: string, content: string) => Promise<unknown>
}) {
  const form = useAppForm({
    defaultValues: {when: defaultWhen, content: devoUrl},
    validators: {onChange: scheduleSchema},
    onSubmit: ({value}) => onSchedule(value.when, value.content).catch(() => {}),
  })
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="when">{(field) => <field.DateTimeField label="Send at" />}</form.AppField>
      <form.AppField name="content">
        {(field) => (
          <field.TextareaField label="Message" rows={4} placeholder={devoUrl} description={`Link: ${devoUrl}`} />
        )}
      </form.AppField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton
            size="sm"
            pendingLabel={
              <>
                <Spinner size="sm" className="mr-1" />
                Schedule
              </>
            }
          >
            Schedule
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  )
}
