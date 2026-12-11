import {useAppForm} from '@/components/form/app-form'
import {ColorSwatches} from '@/components/prayer-sheet/color-swatches'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {PageSpinner} from '@/components/ui/spinner'
import {useFormSavedCopy} from '@/hooks/use-form-saved-copy'
import type {PrayerSheetMinistryItem, PrayerSheetSettings} from '@/lib/api'
import {updatePrayerSheetMinistryItems, updatePrayerSheetSettings} from '@/lib/api'
import {prayerSheetQueries} from '@/lib/queries/prayer-sheet'
import {queryKeys} from '@/lib/query-keys'
import {cn} from '@/lib/utils'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Bold, GripVertical, Plus, Trash2} from 'lucide-react'
import {toast} from 'sonner'

const SUNDAY_LABELS = ['1st Sunday', '2nd Sunday', '3rd Sunday', '4th Sunday', '5th Sunday'] as const
const COLOR_KEYS = ['colorSunday1', 'colorSunday2', 'colorSunday3', 'colorSunday4', 'colorSunday5'] as const

type ColorKey = (typeof COLOR_KEYS)[number]

// ─── Color rotation slot ──────────────────────────────────────────────────────

function ColorSlot({
  label,
  value,
  usedColors,
  onChange,
}: {
  label: string
  value: string
  usedColors: Set<string>
  onChange: (v: string) => void
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm w-24 shrink-0 text-muted-foreground">{label}</span>
      <ColorSwatches value={value} onChange={onChange} usedColors={usedColors} />
    </div>
  )
}

// ─── Ministry item row ────────────────────────────────────────────────────────

type DraftItem = {id: string; text: string; bold: boolean}

function ministryToDraft(items: PrayerSheetMinistryItem[]): DraftItem[] {
  return items.map((item) => ({id: String(item.id), text: item.text, bold: item.bold}))
}

// ─── Main page ────────────────────────────────────────────────────────────────

export function PrayerSheetSettingsSection() {
  const {data: settings, isLoading: settingsLoading} = useQuery(prayerSheetQueries.settings())
  const {data: ministryItems, isLoading: ministryLoading} = useQuery(prayerSheetQueries.ministryItems())

  if (settingsLoading || ministryLoading || !settings) return <PageSpinner />

  return (
    <div className="max-w-2xl space-y-4">
      <HeaderAndColorsForm settings={settings} />
      <MinistryListForm items={ministryItems ?? []} />
    </div>
  )
}

/** The header text and the color rotation: one settings save, with a Save button on each card. */
function HeaderAndColorsForm({settings}: {settings: PrayerSheetSettings}) {
  const queryClient = useQueryClient()
  const saveSettings = useMutation({
    mutationFn: (data: Partial<PrayerSheetSettings>) => updatePrayerSheetSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.prayerSheetSettings})
      toast.success('Settings saved')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to save'),
  })
  const saved = {
    title: settings.title,
    scriptureText: settings.scriptureText,
    scriptureReference: settings.scriptureReference,
    colors: {
      colorSunday1: settings.colorSunday1,
      colorSunday2: settings.colorSunday2,
      colorSunday3: settings.colorSunday3,
      colorSunday4: settings.colorSunday4,
      colorSunday5: settings.colorSunday5,
    } as Record<ColorKey, string>,
  }
  const form = useAppForm({
    defaultValues: saved,
    onSubmit: ({value}) => {
      const {colors, ...text} = value
      return saveSettings.mutateAsync({...text, ...colors}).catch(() => {})
    },
  })
  useFormSavedCopy(form, saved)
  const colors = useSelector(form.store, (s) => s.values.colors)

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {/* ── Title & Scripture ── */}
      <Card>
        <CardHeader>
          <CardTitle>Header</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form.AppField name="title">{(f) => <f.TextField label="Title" />}</form.AppField>
          <form.AppField name="scriptureText">
            {(f) => <f.TextareaField label="Scripture text" rows={3} className="resize-none" />}
          </form.AppField>
          <form.AppField name="scriptureReference">{(f) => <f.TextField label="Scripture reference" />}</form.AppField>
          <form.AppForm>
            <form.SubmitButton>Save</form.SubmitButton>
          </form.AppForm>
        </CardContent>
      </Card>

      {/* ── Color rotation ── */}
      <Card>
        <CardHeader>
          <CardTitle>Color Rotation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Each new edition auto-picks the color for that Sunday&apos;s position in the month. Colors are mutually
            exclusive — once one is chosen, it&apos;s unavailable for others.
          </p>
          {COLOR_KEYS.map((key, idx) => (
            <ColorSlot
              key={key}
              label={SUNDAY_LABELS[idx]}
              value={colors[key]}
              usedColors={
                new Set(
                  Object.entries(colors)
                    .filter(([k]) => k !== key)
                    .map(([, v]) => v),
                )
              }
              onChange={(v) => form.setFieldValue(`colors.${key}`, v)}
            />
          ))}
          <form.AppForm>
            <form.SubmitButton className="mt-2">Save Colors</form.SubmitButton>
          </form.AppForm>
        </CardContent>
      </Card>
    </form>
  )
}

/** The back page's ministry lines. */
function MinistryListForm({items}: {items: PrayerSheetMinistryItem[]}) {
  const queryClient = useQueryClient()
  const saveMinistry = useMutation({
    mutationFn: (rows: {text: string; bold: boolean; sortOrder: number}[]) => updatePrayerSheetMinistryItems(rows),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.prayerSheetMinistryItems})
      toast.success('Ministry list saved')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to save'),
  })
  const saved = {items: ministryToDraft(items)}
  const form = useAppForm({
    defaultValues: saved,
    onSubmit: ({value}) =>
      saveMinistry.mutateAsync(value.items.map(({text, bold}, idx) => ({text, bold, sortOrder: idx}))).catch(() => {}),
  })
  useFormSavedCopy(form, saved)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ministry List (Back Page)</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
        >
          <p className="text-sm text-muted-foreground">Printed on the back of every prayer sheet. Rarely changes.</p>
          <form.Field name="items" mode="array">
            {(list) => (
              <div className="space-y-2">
                {list.state.value.map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <GripVertical className="w-4 h-4 text-muted-foreground/40 shrink-0" />
                    <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{idx + 1}.</span>
                    {/* Bold is read through its own field: the array field does not re-render on it. */}
                    <form.Field name={`items[${idx}].bold`}>
                      {(boldField) => (
                        <>
                          <form.Field name={`items[${idx}].text`}>
                            {(f) => (
                              <Input
                                aria-label={`Line ${idx + 1}`}
                                className={cn('flex-1', boldField.state.value && 'font-bold')}
                                value={f.state.value}
                                onChange={(e) => f.handleChange(e.target.value)}
                                onBlur={f.handleBlur}
                              />
                            )}
                          </form.Field>
                          <Button
                            type="button"
                            variant={boldField.state.value ? 'secondary' : 'ghost'}
                            size="icon-sm"
                            className="shrink-0"
                            aria-pressed={boldField.state.value}
                            onClick={() => boldField.handleChange(!boldField.state.value)}
                            title="Toggle bold"
                          >
                            <Bold className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </form.Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive shrink-0"
                      onClick={() => list.removeValue(idx)}
                      title="Remove line"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </form.Field>
          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => form.pushFieldValue('items', {id: `new-${Date.now()}`, text: '', bold: false})}
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add item
            </Button>
            <form.AppForm>
              <form.SubmitButton size="sm">Save Ministry List</form.SubmitButton>
            </form.AppForm>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
