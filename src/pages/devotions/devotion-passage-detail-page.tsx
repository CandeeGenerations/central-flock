import {ConfirmDialog} from '@/components/confirm-dialog'
import {PassageSourceBadge} from '@/components/devotions/passage-badges'
import {TalkingPointsPresenter} from '@/components/talking-points-presenter'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {PageSpinner} from '@/components/ui/spinner'
import {Textarea} from '@/components/ui/textarea'
import {deletePoolPassage, updatePoolPassage, youtubeSearchUrl} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, getRouteApi, useNavigate} from '@tanstack/react-router'
import {AlertTriangle, ArrowLeft, ExternalLink, Maximize2, Save, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

const TYPE_COLORS: Record<string, string> = {
  original: '#ef4444',
  favorite: '#a855f7',
  guest: '#3b82f6',
  revisit: '#22c55e',
}

const TYPE_LABELS: Record<string, string> = {
  original: 'Original',
  favorite: 'Favorite',
  guest: 'Guest',
  revisit: 'Revisit',
}

interface PassageForm {
  title: string
  bibleReference: string
  talkingPoints: string
  subcode: string
  recorded: boolean
}

const routeApi = getRouteApi('/_app/devotions/passages/$id')

export function DevotionPassageDetailPage() {
  const {id} = routeApi.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [presenterOpen, setPresenterOpen] = useState(false)

  const [form, setForm] = useState<PassageForm>({
    title: '',
    bibleReference: '',
    talkingPoints: '',
    subcode: '',
    recorded: false,
  })
  const [loadedPassageId, setLoadedPassageId] = useState<number | null>(null)

  // Fetch all pool passages and find the one we need
  const {data: passages, isLoading} = useQuery(devotionsQueries.passagesPool('all'))

  const passage = passages?.find((p) => p.id === Number(id))

  if (passage && loadedPassageId !== passage.id) {
    setLoadedPassageId(passage.id)
    setForm({
      title: passage.title,
      bibleReference: passage.bibleReference,
      talkingPoints: passage.talkingPoints,
      subcode: passage.subcode ?? '',
      recorded: passage.recorded,
    })
  }

  // Scripture lookup for this passage's reference
  const {data: scriptureMatches} = useQuery({
    ...devotionsQueries.scriptureLookup(passage?.bibleReference ?? ''),
    enabled: !!passage?.bibleReference && passage.bibleReference.length >= 2,
  })

  const saveMutation = useMutation({
    mutationFn: () => updatePoolPassage(Number(id), form),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.passagesPool()})
      toast.success('Passage updated')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deletePoolPassage(Number(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.passagesPool()})
      navigate({to: '/devotions/passages'})
      toast.success('Passage deleted')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const update = (patch: Partial<PassageForm>) => setForm((f) => ({...f, ...patch}))

  if (isLoading) return <PageSpinner />
  if (!passage) return <div className="p-6">Passage not found</div>

  // Flatten all matching devotions from scripture lookup
  const matchingDevotions = scriptureMatches?.flatMap((m) => m.devotions) ?? []

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate({to: '/devotions/passages'})}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h2 className="text-2xl font-bold">Passage</h2>
        {passage.used ? <Badge variant="secondary">Used</Badge> : <Badge variant="default">Available</Badge>}
        {matchingDevotions.length > 0 && (
          <Badge variant={matchingDevotions.length > 2 ? 'destructive' : 'secondary'}>
            {matchingDevotions.length}x in devotions
          </Badge>
        )}
        <PassageSourceBadge source={passage.source} />
      </div>

      {passage.warnings.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" /> Talking points like an earlier use
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Scan auto-fill skips this Passage; you can still pick it. Checked by{' '}
              {passage.warnings[0].method === 'claude' ? 'Claude' : 'word overlap'}.
            </p>
            {passage.warnings.map((w, i) => (
              <div key={i} className="space-y-1">
                <div className="font-medium">
                  {w.earlier}
                  {w.earlierTitle ? ` · ${w.earlierTitle}` : ''} ({w.sharedVerses})
                </div>
                <div className="text-muted-foreground">{w.reason}</div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground">{w.earlierPoints}</pre>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Title</Label>
            <Input value={form.title} onChange={(e) => update({title: e.target.value})} placeholder="Passage title" />
          </div>
          <div>
            <Label>Bible Reference</Label>
            <Input
              value={form.bibleReference}
              onChange={(e) => update({bibleReference: e.target.value})}
              placeholder="e.g. John 3:16"
            />
            {form.bibleReference && (
              <a
                href={`https://www.biblegateway.com/passage/?search=${encodeURIComponent(form.bibleReference)}&version=AKJV`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline mt-1 inline-block"
              >
                Open in BibleGateway
              </a>
            )}
          </div>
          <div>
            <div className="flex items-center justify-between">
              <Label>Talking Points</Label>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setPresenterOpen(true)}
                disabled={!form.talkingPoints}
              >
                <Maximize2 className="h-3.5 w-3.5 mr-1.5" />
                Present
              </Button>
            </div>
            <Textarea
              value={form.talkingPoints}
              onChange={(e) => update({talkingPoints: e.target.value})}
              rows={6}
              placeholder="Key phrases for the devotion"
            />
          </div>
          <div>
            <Label>Subcode</Label>
            <Input
              value={form.subcode}
              onChange={(e) => update({subcode: e.target.value})}
              placeholder="Recording slot, e.g. 019 - B-B"
            />
            <p className="text-xs text-muted-foreground mt-1">Copies to the devotion when this passage is assigned.</p>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox checked={form.recorded} onCheckedChange={(checked) => update({recorded: !!checked})} />
            <span className="text-sm">Recorded</span>
          </label>

          {passage.devotionId && (
            <div className="text-sm text-muted-foreground">
              Assigned to devotion{' '}
              <Link
                to="/devotions/$id"
                params={{id: String(passage.devotionId)}}
                className="text-primary hover:underline"
              >
                #{passage.devotionId}
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Scripture Usage */}
      {matchingDevotions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Scripture Usage</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">
              This reference has been used in {matchingDevotions.length} devotion
              {matchingDevotions.length !== 1 ? 's' : ''}:
            </p>
            <div className="space-y-2">
              {matchingDevotions.map((d) => (
                <div key={d.id} className="flex items-center gap-3 py-2 border-b last:border-0">
                  <Link
                    to="/devotions/$id"
                    params={{id: String(d.id)}}
                    className="text-primary hover:underline font-medium"
                  >
                    #{String(d.number).padStart(3, '0')}
                  </Link>
                  <span className="text-sm text-muted-foreground">{formatDate(d.date)}</span>
                  <Badge
                    variant="outline"
                    className="text-xs"
                    style={{borderColor: TYPE_COLORS[d.devotionType], color: TYPE_COLORS[d.devotionType]}}
                  >
                    {TYPE_LABELS[d.devotionType] || d.devotionType}
                    {d.guestSpeaker ? ` - ${d.guestSpeaker}` : ''}
                  </Badge>
                  <span className="text-xs text-muted-foreground truncate flex-1">{d.bibleReference}</span>
                  <a
                    href={youtubeSearchUrl(d.number)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex items-center justify-end gap-2">
        {!passage.used && (
          <Button variant="destructive" size="sm" onClick={() => setDeleteConfirmOpen(true)}>
            <Trash2 className="h-4 w-4 mr-1.5" />
            Delete
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => navigate({to: '/devotions/passages'})}>
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back
        </Button>
        <Button size="sm" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
          <Save className="h-4 w-4 mr-1.5" />
          {saveMutation.isPending ? 'Saving...' : 'Save'}
        </Button>
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete this passage?"
        description="This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />

      <TalkingPointsPresenter
        open={presenterOpen}
        onClose={() => setPresenterOpen(false)}
        title={form.title}
        subcode={form.subcode}
        reference={form.bibleReference}
        content={form.talkingPoints}
      />
    </div>
  )
}

function formatDate(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})
}
