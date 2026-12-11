import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {useFormSavedCopy} from '@/hooks/use-form-saved-copy'
import {useServiceTimes} from '@/hooks/use-service-times'
import {schedulesQueries} from '@/lib/queries/schedules'
import {schedulesKeys, uploadSchedulesLogo} from '@/lib/schedules-api'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {ImagePlus, Trash2} from 'lucide-react'
import {useRef} from 'react'
import {toast} from 'sonner'

import {TypeDefaultsCard, saveType} from './shared'

/**
 * Music Schedule settings. The service headings table is the one piece with no
 * equivalent in the other types: the two sheets print different words for the
 * same service ("MORNING SERVICE" vs "SUNDAY MORNING"), so each Service Time
 * carries both. See CONTEXT.md → Music Sheet / Sound Booth Sheet.
 */
export function MusicScheduleSettingsSection() {
  const queryClient = useQueryClient()
  const {data: settings} = useQuery(schedulesQueries.settings())
  // Same entry as Attendance settings (queryKeys.serviceTimes(true)), so adding or renaming a Service
  // Time refreshes these headings.
  const {active} = useServiceTimes()

  const graphicInputRef = useRef<HTMLInputElement>(null)
  const uploadGraphic = useMutation({
    mutationFn: (imageData: string) => uploadSchedulesLogo(imageData, 'music_footer'),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: schedulesKeys.settings})
      toast.success('Footer graphic uploaded')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to upload graphic'),
  })

  if (!settings) return <PageSpinner />

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Music Schedule</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <TypeDefaultsCard
            titleLabel="Title prefix"
            titlePrefix={settings.musicSchedule.titlePrefix}
            footerBlocks={settings.musicSchedule.footerBlocks}
            onSave={(p) => saveType(queryClient, {musicSchedule: p})}
            middleSlot={
              <ServiceHeadingsForm
                serviceTimes={active}
                saved={settings.musicSchedule.serviceHeadings}
                onSave={(headings) => saveType(queryClient, {musicSchedule: {serviceHeadings: headings}})}
              />
            }
          />

          <div className="space-y-2">
            <Label className="text-sm font-medium">Footer</Label>
            <p className="text-muted-foreground text-xs">
              Prints on the Musicians sheet. Settings-only — there is deliberately no per-week override.
            </p>
            <div className="flex items-center gap-2">
              <Select
                value={settings.musicSchedule.footerPlacement}
                onValueChange={(v) =>
                  saveType(queryClient, {
                    musicSchedule: {footerPlacement: v as 'last' | 'every' | 'never'},
                  })
                }
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="last">Last Musicians page only</SelectItem>
                  <SelectItem value="every">Every Musicians page</SelectItem>
                  <SelectItem value="never">Never</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Prints under the verse, centred, at the foot of the sheet. */}
            {settings.musicSchedule.footerImagePath ? (
              <div className="flex items-center gap-3 rounded-lg border bg-white p-3">
                <img
                  src={settings.musicSchedule.footerImagePath}
                  alt="Footer graphic"
                  className="max-h-16 object-contain"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => saveType(queryClient, {musicSchedule: {footerImagePath: null}})}
                >
                  <Trash2 className="mr-1 h-3 w-3" />
                  Remove
                </Button>
              </div>
            ) : null}
            <input
              ref={graphicInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => uploadGraphic.mutate(reader.result as string)
                reader.readAsDataURL(file)
                e.target.value = ''
              }}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={uploadGraphic.isPending}
              onClick={() => graphicInputRef.current?.click()}
            >
              <ImagePlus className="mr-2 h-4 w-4" />
              {settings.musicSchedule.footerImagePath ? 'Replace graphic' : 'Upload graphic'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

type Headings = Record<string, {music: string; booth: string}>

/** How the Music Sheet and the Sound Booth Sheet name each Service Time. */
function ServiceHeadingsForm({
  serviceTimes,
  saved,
  onSave,
}: {
  serviceTimes: {id: number; name: string}[]
  saved: Headings
  onSave: (headings: Headings) => Promise<void>
}) {
  const form = useAppForm({defaultValues: {headings: saved}, onSubmit: ({value}) => onSave(value.headings)})
  const dirty = useFormSavedCopy(form, {headings: saved})
  const headings = useSelector(form.store, (s) => s.values.headings)
  const set = (id: number, which: 'music' | 'booth', text: string) =>
    form.setFieldValue('headings', (prev) => ({
      ...prev,
      [id]: {music: prev[String(id)]?.music ?? '', booth: prev[String(id)]?.booth ?? '', [which]: text},
    }))

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <Label className="text-sm font-medium">Service headings</Label>
      <p className="text-muted-foreground text-xs">
        The Music Sheet and the Sound Booth Sheet name the same service differently. Blank falls back to the Service
        Time's name.
      </p>
      <div className="space-y-2">
        <div className="text-muted-foreground grid grid-cols-[1fr_1fr_1fr] gap-2 text-xs">
          <span>Service Time</span>
          <span>Music Sheet</span>
          <span>Sound Booth</span>
        </div>
        {serviceTimes.map((t) => (
          <div key={t.id} className="grid grid-cols-[1fr_1fr_1fr] items-center gap-2">
            <span className="text-sm">{t.name}</span>
            <Input
              aria-label={`${t.name} on the Music Sheet`}
              className="h-8 text-xs"
              placeholder={t.name}
              value={headings[String(t.id)]?.music ?? ''}
              onChange={(e) => set(t.id, 'music', e.target.value)}
            />
            <Input
              aria-label={`${t.name} on the Sound Booth Sheet`}
              className="h-8 text-xs"
              placeholder={t.name}
              value={headings[String(t.id)]?.booth ?? ''}
              onChange={(e) => set(t.id, 'booth', e.target.value)}
            />
          </div>
        ))}
      </div>
      {dirty ? (
        <form.AppForm>
          <form.SubmitButton size="sm">Save headings</form.SubmitButton>
        </form.AppForm>
      ) : null}
    </form>
  )
}
