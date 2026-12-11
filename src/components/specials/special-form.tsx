import {withForm} from '@/components/form/app-form'
import {PerformerMultiPicker} from '@/components/specials/performer-multi-picker'
import {SongPicker} from '@/components/specials/song-picker'
import {Button} from '@/components/ui/button'
import {Label} from '@/components/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {useServiceTimes} from '@/hooks/use-service-times'
import {specialsQueries} from '@/lib/queries/specials'
import {type CreateSpecialBody, SPECIAL_TYPE_LABELS, type SpecialType, type YoutubeExtraction} from '@/lib/specials-api'
import {useSelector} from '@tanstack/react-form'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useQuery} from '@tanstack/react-query'
import {AlertTriangle, ChevronDown, ChevronRight} from 'lucide-react'
import {useEffect, useState} from 'react'
import {z} from 'zod'

export interface SpecialFormState {
  date: string
  // null = a one-off service named by serviceLabel. See docs/adr/0025.
  serviceTimeId: number | null
  serviceLabel: string
  songTitle: string
  hymnId: number | null
  songArranger: string
  songWriter: string
  type: SpecialType
  occasion: string
  performerIds: number[]
  guestPerformers: string[]
  youtubeUrl: string
  notes: string
}

export const emptySpecialFormState = (): SpecialFormState => ({
  date: new Date().toISOString().slice(0, 10),
  serviceTimeId: null,
  serviceLabel: '',
  songTitle: '',
  hymnId: null,
  songArranger: '',
  songWriter: '',
  type: 'solo',
  occasion: '',
  performerIds: [],
  guestPerformers: [],
  youtubeUrl: '',
  notes: '',
})

export const specialSchema = z
  .object({
    date: z.string().min(1, 'Pick the date'),
    serviceTimeId: z.number().nullable(),
    serviceLabel: z.string(),
    songTitle: z.string().refine((v) => v.trim().length > 0, 'Pick or type the song'),
    hymnId: z.number().nullable(),
    songArranger: z.string(),
    songWriter: z.string(),
    type: z.enum(Object.keys(SPECIAL_TYPE_LABELS) as [SpecialType, ...SpecialType[]]),
    occasion: z.string(),
    performerIds: z.array(z.number()),
    guestPerformers: z.array(z.string()),
    youtubeUrl: z
      .string()
      .trim()
      // Stored links may lack a scheme (youtu.be/…), as the extraction accepts them; only spaces are wrong.
      .refine((v) => !/\s/.test(v), 'Enter a link with no spaces'),
    notes: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.serviceTimeId == null && !v.serviceLabel.trim())
      ctx.addIssue({code: 'custom', message: 'Name the service', path: ['serviceLabel']})
  })

/** A pasted link or bare video id as a full https link, the way it should be stored. */
export function fullYoutubeUrl(raw: string): string {
  const v = raw.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(v)) return `https://www.youtube.com/watch?v=${v}`
  if (v && !/^https?:\/\//i.test(v)) return `https://${v}`
  return v
}

/** The form values with what a YouTube extraction found filled in (performers it matched, guests it didn't). */
export function withYoutubeExtraction(
  state: SpecialFormState,
  result: YoutubeExtraction,
  sourceUrl: string,
): SpecialFormState {
  const next: SpecialFormState = {...state, youtubeUrl: fullYoutubeUrl(sourceUrl)}
  if (result.date) next.date = result.date
  if (result.songTitle) next.songTitle = result.songTitle
  if (result.type) next.type = result.type
  if (result.hymnSuggestion) next.hymnId = result.hymnSuggestion.hymnId
  const performerIds = [...next.performerIds]
  const guests = [...next.guestPerformers]
  for (const sug of result.performerSuggestions) {
    if (sug.candidatePersonIds.length === 1) {
      if (!performerIds.includes(sug.candidatePersonIds[0])) performerIds.push(sug.candidatePersonIds[0])
    } else if (sug.candidatePersonIds.length === 0) {
      if (!guests.includes(sug.name)) guests.push(sug.name)
    }
  }
  next.performerIds = performerIds
  next.guestPerformers = guests
  return next
}

function deriveType(linked: number, guest: number): SpecialType {
  const total = linked + guest
  if (total <= 1) return 'solo'
  if (total === 2) return 'duet'
  if (total === 3) return 'trio'
  return 'group'
}

export function toCreateBody(state: SpecialFormState): CreateSpecialBody {
  return {
    date: state.date,
    serviceTimeId: state.serviceTimeId,
    serviceLabel: state.serviceLabel || null,
    songTitle: state.songTitle.trim(),
    hymnId: state.hymnId,
    songArranger: state.songArranger || null,
    songWriter: state.songWriter || null,
    type: state.type,
    occasion: state.occasion || null,
    performerIds: state.performerIds,
    guestPerformers: state.guestPerformers,
    youtubeUrl: state.youtubeUrl || null,
    notes: state.notes || null,
  }
}

/** The Special's fields, shared by New Special and the Special's page. */
export const SpecialFields = withForm({
  defaultValues: emptySpecialFormState(),
  validators: {onChange: specialSchema},
  props: {excludeSpecialId: undefined as number | undefined},
  render: function Render({form, excludeSpecialId}) {
    const serviceTimes = useServiceTimes()
    const state = useSelector(form.store, (st) => st.values)

    const [debouncedSong] = useDebouncedValue(state.songTitle, {wait: 400})
    const [debouncedPerformers] = useDebouncedValue(state.performerIds.join(','), {wait: 400})

    const lastSuggestedType = deriveType(state.performerIds.length, state.guestPerformers.length)

    // The type follows the number of performers, unless it was set to one that doesn't count them.
    useEffect(() => {
      const current = form.getFieldValue('type')
      if (current === 'instrumental' || current === 'other') return
      if (current !== lastSuggestedType) form.setFieldValue('type', lastSuggestedType, {dontUpdateMeta: true})
    }, [form, lastSuggestedType])

    const {data: warnings} = useQuery({
      ...specialsQueries.repeatWarnings({
        songTitle: debouncedSong.trim() || undefined,
        hymnId: state.hymnId ?? undefined,
        performerIds: debouncedPerformers ? debouncedPerformers.split(',').map(Number) : [],
        excludeSpecialId,
      }),
      enabled: state.songTitle.trim().length > 0 || state.performerIds.length > 0,
    })

    const [moreOpen, setMoreOpen] = useState(false)
    const moreCount = [state.songArranger, state.songWriter, state.occasion, state.youtubeUrl, state.notes].filter(
      (v) => v.trim().length > 0,
    ).length

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <form.AppField name="date">{(f) => <f.DateField label="Date" />}</form.AppField>
          <div className="space-y-2">
            <form.Field name="serviceTimeId">
              {(f) => (
                <div className="space-y-1">
                  <Label htmlFor="service-type">Service</Label>
                  <Select
                    value={f.state.value == null ? 'other' : String(f.state.value)}
                    onValueChange={(v) => f.handleChange(v === 'other' ? null : Number(v))}
                  >
                    <SelectTrigger id="service-type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {serviceTimes.active.map((st) => (
                        <SelectItem key={st.id} value={String(st.id)}>
                          {st.name}
                        </SelectItem>
                      ))}
                      {/* A one-off carries its own label and can never be double booked. */}
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </form.Field>
            {state.serviceTimeId == null && (
              <form.AppField name="serviceLabel">
                {(f) => <f.TextField aria-label="Service label" placeholder="Service label (e.g. Christmas Eve)" />}
              </form.AppField>
            )}
          </div>
          <form.AppField name="type">
            {(f) => (
              <f.SelectField
                label="Type"
                searchable={false}
                className="w-full"
                options={(Object.keys(SPECIAL_TYPE_LABELS) as SpecialType[]).map((t) => ({
                  value: t,
                  label: SPECIAL_TYPE_LABELS[t],
                }))}
              />
            )}
          </form.AppField>
        </div>

        <form.Field name="songTitle">
          {(f) => (
            <div className="space-y-2">
              <Label>Song</Label>
              <SongPicker
                songTitle={state.songTitle}
                hymnId={state.hymnId}
                onChange={({songTitle, hymnId}) => {
                  f.handleChange(songTitle)
                  form.setFieldValue('hymnId', hymnId)
                }}
              />
              {(f.state.meta.isBlurred || f.form.state.submissionAttempts > 0) && f.state.meta.errors.length > 0 ? (
                <p role="alert" className="text-destructive text-xs">
                  Pick or type the song
                </p>
              ) : null}
            </div>
          )}
        </form.Field>

        <div>
          <Label>Performers</Label>
          <PerformerMultiPicker
            value={state.performerIds}
            onChange={(ids) => form.setFieldValue('performerIds', ids)}
            guestPerformers={state.guestPerformers}
            onGuestChange={(g) => form.setFieldValue('guestPerformers', g)}
          />
        </div>

        <div className="rounded-3xl bg-input/50 ring-1 ring-foreground/5 dark:ring-foreground/10 overflow-hidden">
          <button
            type="button"
            className="flex items-center gap-2 w-full px-4 py-2.5 text-sm font-medium hover:bg-foreground/5 transition-colors cursor-pointer"
            onClick={() => setMoreOpen(!moreOpen)}
          >
            {moreOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            More details
            {moreCount > 0 && <span className="text-xs text-muted-foreground">({moreCount})</span>}
          </button>
          {moreOpen && (
            <div className="mx-2 mt-2 mb-2 rounded-2xl bg-card p-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <form.AppField name="songArranger">
                  {(f) => <f.TextField id="arranger" label="Arranger" placeholder='e.g. "arr. Mark Hayes"' />}
                </form.AppField>
                <form.AppField name="songWriter">{(f) => <f.TextField id="writer" label="Writer" />}</form.AppField>
              </div>
              <form.AppField name="occasion">
                {(f) => <f.TextField id="occasion" label="Occasion" placeholder="e.g. Easter, Mother's Day" />}
              </form.AppField>
              <form.AppField name="youtubeUrl">
                {(f) => (
                  <f.TextField id="youtube" label="YouTube URL" placeholder="https://www.youtube.com/watch?v=..." />
                )}
              </form.AppField>
              <form.AppField name="notes">{(f) => <f.TextareaField id="notes" label="Notes" rows={3} />}</form.AppField>
            </div>
          )}
        </div>

        {warnings && (warnings.songRepeat || warnings.performerRepeats.length > 0) && (
          <div className="border rounded-md bg-yellow-50 dark:bg-yellow-950/30 p-3 space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-yellow-900 dark:text-yellow-200">
              <AlertTriangle className="h-4 w-4" />
              Repeat warnings
            </div>
            {warnings.songRepeat && (
              <div className="text-sm text-yellow-900 dark:text-yellow-200">
                Same song performed on {warnings.songRepeat.date}: "{warnings.songRepeat.songTitle}"
              </div>
            )}
            {warnings.performerRepeats.map((r) => (
              <div key={`${r.personId}-${r.specialId}`} className="text-sm text-yellow-900 dark:text-yellow-200">
                Performer #{r.personId} performed on {r.date}.
              </div>
            ))}
          </div>
        )}
      </div>
    )
  },
})

/** Cancel (optional) and the submit button. Put it inside the Special's `<form>`. */
export const SpecialFormSaveBar = withForm({
  defaultValues: emptySpecialFormState(),
  props: {onCancel: undefined as (() => void) | undefined, saveLabel: 'Save'},
  render: function Render({form, onCancel, saveLabel}) {
    const isSubmitting = useSelector(form.store, (st) => st.isSubmitting)
    return (
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
        <form.AppForm>
          <form.SubmitButton>{saveLabel}</form.SubmitButton>
        </form.AppForm>
      </div>
    )
  },
})
