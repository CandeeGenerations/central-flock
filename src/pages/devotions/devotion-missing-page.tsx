import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Spinner} from '@/components/ui/spinner'
import {Textarea} from '@/components/ui/textarea'
import {analyzeBibleVerses, createDevotion} from '@/lib/devotion-api'
import {isEnterKey} from '@/lib/keyboard'
import {useMutation} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {BookOpen, Plus, Video} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

const missingDevotionSchema = z.object({
  date: z.string().min(1, 'Pick a date'),
  number: z.string().regex(/^\d+$/, 'Enter the devotion number'),
  bibleReference: z.string().trim().min(1, 'Enter a Bible reference'),
  songName: z.string(),
})

type MissingDevotion = z.infer<typeof missingDevotionSchema>

const routeApi = getRouteApi('/_app/devotions/missing')

export function DevotionMissingPage() {
  const navigate = useNavigate()
  const params = routeApi.useSearch()

  const [url, setUrl] = useState('')
  const [analysis, setAnalysis] = useState('')

  const [analyzeError, setAnalyzeError] = useState<{
    message: string
    status?: number
    statusText?: string
    contentType?: string
    stack?: string
    bodyText?: string
  } | null>(null)

  const analyzeMutation = useMutation({
    mutationFn: (u: string) => analyzeBibleVerses(u),
    onSuccess: (data) => {
      setAnalysis(data.result)
      toast.success(`Analyzed ${data.transcriptSegments} transcript segments`)
    },
    onError: (err) => {
      const e = err as Error & {
        status?: number
        statusText?: string
        contentType?: string
        bodyText?: string
      }
      setAnalyzeError({
        message: e?.message ?? 'Failed to analyze',
        status: e?.status,
        statusText: e?.statusText,
        contentType: e?.contentType,
        stack: e?.stack,
        bodyText: e?.bodyText,
      })
    },
  })

  const createMutation = useMutation({
    mutationFn: ({date, number, bibleReference, songName}: MissingDevotion) =>
      createDevotion({
        date,
        number: parseInt(number, 10),
        devotionType: 'original',
        bibleReference: bibleReference.trim(),
        songName: songName.trim() || null,
        produced: true,
        rendered: true,
        youtube: true,
        facebookInstagram: true,
        podcast: true,
      }),
    onSuccess: (d) => {
      toast.success(`Devotion #${d.number} created`)
      navigate({to: '/devotions/$id', params: {id: String(d.id)}})
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create devotion'),
  })

  const form = useAppForm({
    defaultValues: {
      date: params.date ?? '',
      number: params.number !== undefined ? String(params.number) : '',
      bibleReference: '',
      songName: '',
    } satisfies MissingDevotion,
    validators: {onChange: missingDevotionSchema},
    onSubmit: ({value}) => createMutation.mutateAsync(value).catch(() => {}),
  })

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold">Add Missing Devotion</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Analyze a YouTube video for Bible references, then quickly add the devotion.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Video className="h-5 w-5 text-red-500" />
            Find Bible References
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="yt-url">YouTube URL or video ID</Label>
            <div className="flex gap-2">
              <Input
                id="yt-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=… or video ID"
                onKeyDown={(e) => {
                  if (isEnterKey(e) && url.trim()) analyzeMutation.mutate(url.trim())
                }}
              />
              <Button
                onClick={() => analyzeMutation.mutate(url.trim())}
                disabled={!url.trim() || analyzeMutation.isPending}
              >
                {analyzeMutation.isPending ? <Spinner className="h-4 w-4" /> : 'Analyze'}
              </Button>
            </div>
          </div>

          {analysis && (
            <div className="space-y-2">
              <Label>References found</Label>
              <pre className="whitespace-pre-wrap rounded-md border bg-muted/50 p-3 text-sm font-sans">{analysis}</pre>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            Add Devotion
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void form.handleSubmit()
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <form.AppField name="date">{(field) => <field.DateField label="Date" />}</form.AppField>
              <form.AppField name="number">
                {(field) => <field.TextField label="Number" inputMode="numeric" placeholder="e.g. 1234" />}
              </form.AppField>
            </div>
            <form.AppField name="bibleReference">
              {(field) => <field.TextField label="Bible Reference" placeholder='e.g. "John 3:16"' />}
            </form.AppField>
            <form.AppField name="songName">
              {(field) => <field.TextField label="Song Name (optional)" placeholder="e.g. Amazing Grace" />}
            </form.AppField>
            <div className="space-y-2">
              <Label htmlFor="devo-notes">Analysis notes (not saved)</Label>
              <Textarea
                id="devo-notes"
                value={analysis}
                // oxlint-disable-next-line central-flock-forms/no-field-state-in-form -- scratch space, never saved
                onChange={(e) => setAnalysis(e.target.value)}
                rows={4}
                placeholder="Scratch space — e.g. paste references from above to pick one"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => navigate({to: '/devotions/audit'})}>
                Cancel
              </Button>
              <form.AppForm>
                <form.SubmitButton
                  pendingLabel={
                    <>
                      <Spinner className="h-4 w-4" />
                      Add Devotion
                    </>
                  }
                >
                  <Plus className="h-4 w-4" />
                  Add Devotion
                </form.SubmitButton>
              </form.AppForm>
            </div>
          </form>
        </CardContent>
      </Card>

      <Dialog open={analyzeError !== null} onOpenChange={(open) => !open && setAnalyzeError(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Analysis failed
              {analyzeError?.status
                ? ` (${analyzeError.status}${analyzeError.statusText ? ` ${analyzeError.statusText}` : ''})`
                : ''}
            </DialogTitle>
            <DialogDescription>The video analysis request failed. Full error details below.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 max-h-[60vh] overflow-auto">
            <div className="space-y-1">
              <Label>Message</Label>
              <pre className="whitespace-pre-wrap rounded-md border bg-muted/50 p-3 text-sm font-mono">
                {analyzeError?.message}
              </pre>
            </div>
            {analyzeError?.contentType && (
              <div className="space-y-1">
                <Label>Content-Type</Label>
                <pre className="whitespace-pre-wrap rounded-md border bg-muted/50 p-3 text-xs font-mono">
                  {analyzeError.contentType}
                </pre>
              </div>
            )}
            <div className="space-y-1">
              <Label>
                Response body {analyzeError?.bodyText ? `(${analyzeError.bodyText.length} chars)` : '(empty)'}
              </Label>
              <pre className="whitespace-pre-wrap rounded-md border bg-muted/50 p-3 text-xs font-mono">
                {analyzeError?.bodyText ? analyzeError.bodyText : '(no response body)'}
              </pre>
            </div>
            {analyzeError?.stack && (
              <div className="space-y-1">
                <Label>Stack</Label>
                <pre className="whitespace-pre-wrap rounded-md border bg-muted/50 p-3 text-xs font-mono">
                  {analyzeError.stack}
                </pre>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                const text = [
                  `Status: ${analyzeError?.status ?? 'unknown'} ${analyzeError?.statusText ?? ''}`.trim(),
                  `Content-Type: ${analyzeError?.contentType ?? '(none)'}`,
                  `Message: ${analyzeError?.message}`,
                  `Body: ${analyzeError?.bodyText || '(empty)'}`,
                  analyzeError?.stack ? `Stack: ${analyzeError.stack}` : '',
                ]
                  .filter(Boolean)
                  .join('\n\n')
                navigator.clipboard.writeText(text)
                toast.success('Error copied to clipboard')
              }}
            >
              Copy
            </Button>
            <Button onClick={() => setAnalyzeError(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
