import {useAppForm} from '@/components/form/app-form'
import {HymnResultView} from '@/components/hymn-result-view'
import {PageHeader} from '@/components/page-header'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {type HymnSuggestionResult, type HymnalFilter, runHymnSuggestion} from '@/lib/hymns-api'
import {hymnsQueries} from '@/lib/queries/hymns'
import {queryKeys} from '@/lib/query-keys'
import {cn} from '@/lib/utils'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {Sparkles} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

const FILTER_OPTIONS: Array<{value: HymnalFilter; label: string}> = [
  {value: 'both', label: 'Both'},
  {value: 'burgundy', label: 'Burgundy'},
  {value: 'silver', label: 'Silver'},
]

const prepSchema = z.object({
  title: z.string().trim().min(1, 'Enter the sermon title'),
  scriptureText: z.string().trim().min(1, 'Enter the sermon text'),
  theme: z.string().trim().min(1, 'Describe the theme'),
  audience: z.string().trim().min(1, 'Describe the audience'),
})

export function HymnsPrepPage() {
  const [title, setTitle] = usePersistedState('hymns.prep.title', '')
  const [scriptureText, setScriptureText] = usePersistedState('hymns.prep.scripture', '')
  const [theme, setTheme] = usePersistedState('hymns.prep.theme', '')
  const [audience, setAudience] = usePersistedState('hymns.prep.audience', '')
  const [hymnalFilter, setHymnalFilter] = usePersistedState<HymnalFilter>('hymns.prep.filter', 'both')
  const [result, setResult] = useState<HymnSuggestionResult | null>(null)

  const queryClient = useQueryClient()
  const {data: recentSearches} = useQuery(hymnsQueries.searches({pageSize: 8}))

  const mutation = useMutation({
    mutationFn: (details: z.infer<typeof prepSchema>) => runHymnSuggestion({...details, hymnalFilter}),
    onSuccess: (data) => {
      setResult(data)
      // Each suggestion is saved as a search, so the recent list, the searches page and the palette refresh.
      queryClient.invalidateQueries({queryKey: queryKeys.hymnSearches})
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Suggestion failed'),
  })

  // The details are kept between visits: each edit is written back to its persisted key.
  const form = useAppForm({
    defaultValues: {title, scriptureText, theme, audience},
    validators: {onChange: prepSchema},
    listeners: {
      onChange: ({formApi}) => {
        const v = formApi.state.values
        setTitle(v.title)
        setScriptureText(v.scriptureText)
        setTheme(v.theme)
        setAudience(v.audience)
      },
    },
    onSubmit: ({value}) => {
      setResult(null)
      return mutation.mutateAsync(value).catch(() => {})
    },
  })

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl">
      <PageHeader title="Suggest a new song service" />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Sermon Details</CardTitle>
          <p className="text-xs text-muted-foreground">
            Fill in what you'd tell a worship leader. The more specific the theme, the better the picks.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void form.handleSubmit()
            }}
          >
            <form.AppField name="title">
              {(field) => (
                <field.TextField label="Title" placeholder="e.g. God Is Light" disabled={mutation.isPending} />
              )}
            </form.AppField>
            <form.AppField name="scriptureText">
              {(field) => (
                <field.TextField
                  label="Text"
                  placeholder="e.g. 1 John 1:5; Ephesians 5:8"
                  disabled={mutation.isPending}
                />
              )}
            </form.AppField>
            <form.AppField name="theme">
              {(field) => (
                <field.TextareaField
                  label="Theme"
                  placeholder="e.g. God is light, in Him is no darkness, we should be lights shining Jesus to others…"
                  rows={3}
                  disabled={mutation.isPending}
                />
              )}
            </form.AppField>
            <form.AppField name="audience">
              {(field) => (
                <field.TextField label="Audience" placeholder="e.g. mostly saved" disabled={mutation.isPending} />
              )}
            </form.AppField>

            <div>
              <Label>Hymnal</Label>
              <div className="flex gap-2 mt-1">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setHymnalFilter(opt.value)}
                    disabled={mutation.isPending}
                    className={cn(
                      'px-3 py-1.5 rounded-md border text-sm transition-colors',
                      hymnalFilter === opt.value
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background hover:bg-muted border-border',
                      mutation.isPending && 'opacity-50 cursor-not-allowed',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1">
              <form.AppForm>
                <form.SubmitButton className="w-full sm:w-auto" pendingLabel="Building song service…">
                  <Sparkles className="h-4 w-4 mr-1" />
                  Suggest Song Service
                </form.SubmitButton>
              </form.AppForm>
            </div>
          </form>

          {recentSearches && recentSearches.searches.length > 0 && (
            <div className="pt-2 flex flex-wrap gap-2 items-center">
              <span className="text-xs text-muted-foreground">Recent:</span>
              {recentSearches.searches.map((s) => (
                <Link
                  key={s.id}
                  to="/music/hymns/searches/$id"
                  params={{id: String(s.id)}}
                  className="text-xs px-2 py-1 rounded-full border border-border hover:bg-muted transition-colors"
                >
                  {s.title}
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {mutation.isPending && (
        <Card>
          <CardContent className="pt-4 space-y-3">
            <div className="h-4 bg-muted animate-pulse rounded w-3/4" />
            <div className="h-4 bg-muted animate-pulse rounded w-1/2" />
            <div className="h-4 bg-muted animate-pulse rounded w-5/6" />
            <p className="text-sm text-muted-foreground text-center pt-2">Asking Claude to build a song service…</p>
          </CardContent>
        </Card>
      )}

      {result && !mutation.isPending && (
        <>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">
                Generated in {(result.durationMs / 1000).toFixed(1)}s from {result.candidateCount} hymns ·{' '}
                <Link to="/music/hymns/searches/$id" params={{id: String(result.searchId)}} className="underline">
                  view saved search
                </Link>
              </p>
            </CardContent>
          </Card>
          <HymnResultView sections={result.sections} />
        </>
      )}
    </div>
  )
}
