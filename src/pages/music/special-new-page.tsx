import {useAppForm} from '@/components/form/app-form'
import {
  SpecialFields,
  SpecialFormSaveBar,
  type SpecialFormState,
  emptySpecialFormState,
  specialSchema,
  toCreateBody,
  withYoutubeExtraction,
} from '@/components/specials/special-form'
import {YoutubeExtractCard} from '@/components/specials/youtube-extract-card'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {queryKeys} from '@/lib/query-keys'
import {type YoutubeExtraction, specialsApi} from '@/lib/specials-api'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from '@tanstack/react-router'
import {toast} from 'sonner'

export function SpecialNewPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const createMutation = useMutation({
    mutationFn: (state: SpecialFormState) => specialsApi.create(toCreateBody(state)),
    onSuccess: (created) => {
      toast.success('Special created')
      qc.invalidateQueries({queryKey: queryKeys.specials})
      navigate({to: '/music/specials/$id', params: {id: String(created.id)}})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const form = useAppForm({
    defaultValues: emptySpecialFormState(),
    validators: {onChange: specialSchema},
    onSubmit: ({value}) => createMutation.mutateAsync(value).catch(() => {}),
  })

  const onYoutubeExtracted = (result: YoutubeExtraction, sourceUrl: string) => {
    const next = withYoutubeExtraction(form.state.values, result, sourceUrl)
    for (const key of Object.keys(next) as (keyof SpecialFormState)[]) form.setFieldValue(key, next[key] as never)
  }

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-4xl">
      <h1 className="text-2xl font-semibold">New Special</h1>

      <YoutubeExtractCard onExtracted={onYoutubeExtracted} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault()
              void form.handleSubmit()
            }}
          >
            <SpecialFields form={form} excludeSpecialId={undefined} />
            <SpecialFormSaveBar form={form} onCancel={() => navigate({to: '/music/specials'})} saveLabel="Create" />
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
