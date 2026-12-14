import {useAppForm} from '@/components/form/app-form'
import {validFields} from '@/components/form/valid-fields'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {MultiSelect} from '@/components/ui/multi-select'
import {PageSpinner} from '@/components/ui/spinner'
import type {Group} from '@/lib/api'
import {groupsQueries} from '@/lib/queries/groups'
import {schedulesQueries} from '@/lib/queries/schedules'
import type {SchedulesSettings} from '@/lib/schedules-api'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {z} from 'zod'

import {FairBoothFooterEditor, saveType} from './shared'

export function FairBoothSettingsSection() {
  const {data: settings} = useQuery(schedulesQueries.settings())
  const {data: groups} = useQuery(groupsQueries.list())

  if (!settings) return <PageSpinner />
  return <FairBoothSettings settings={settings} groups={groups} />
}

const fairBoothSchema = z.object({
  titlePrefix: z.string(),
  minSignupsForBold: z.string().trim().regex(/^\d+$/, 'Enter a whole number'),
  personalShiftsIntro: z.string(),
  reminderSendTime: z.string().regex(/^\d{2}:\d{2}$/, 'Pick a time'),
})

/**
 * The Fair Booth settings. Each text field saves when it is left with a change. No reseed after the
 * save: the values already match, and a reset would drop typing in the next field.
 */
function FairBoothSettings({settings, groups}: {settings: SchedulesSettings; groups: Group[] | undefined}) {
  const queryClient = useQueryClient()
  const fb = settings.fairBooth
  const saved = {
    titlePrefix: fb.titlePrefix,
    minSignupsForBold: String(fb.minSignupsForBold),
    personalShiftsIntro: fb.personalShiftsIntro,
    reminderSendTime: fb.reminderSendTime,
  }
  const form = useAppForm({
    defaultValues: saved,
    validators: {onChange: fairBoothSchema},
    // Save the fields that pass on their own: one field with an error never blocks the others.
    listeners: {onBlur: ({formApi}) => void save(validFields(fairBoothSchema, formApi.state.values))},
  })
  const save = (value: Partial<typeof saved>) => {
    const patch: Partial<SchedulesSettings['fairBooth']> = {}
    if (value.titlePrefix !== undefined && value.titlePrefix !== fb.titlePrefix) patch.titlePrefix = value.titlePrefix
    if (value.minSignupsForBold !== undefined && Number(value.minSignupsForBold) !== fb.minSignupsForBold)
      patch.minSignupsForBold = Number(value.minSignupsForBold)
    if (value.personalShiftsIntro !== undefined && value.personalShiftsIntro !== fb.personalShiftsIntro)
      patch.personalShiftsIntro = value.personalShiftsIntro
    if (value.reminderSendTime !== undefined && value.reminderSendTime !== fb.reminderSendTime)
      patch.reminderSendTime = value.reminderSendTime
    if (Object.keys(patch).length > 0) return saveType(queryClient, {fairBooth: patch})
  }

  return (
    <div className="max-w-2xl space-y-4">
      {/* Fair Booth */}
      <Card>
        <CardHeader>
          <CardTitle>Fair Booth</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <form.AppField name="titlePrefix">{(f) => <f.TextField label="Title prefix" />}</form.AppField>
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Roster groups</Label>
            <p className="text-muted-foreground text-xs">
              Union of these groups becomes the live fair roster (page 2 of the schedule).
            </p>
            <MultiSelect
              value={settings.fairBooth.rosterGroupIds.map(String)}
              onValueChange={(v) =>
                saveType(queryClient, {
                  fairBooth: {rosterGroupIds: v.map(Number).filter((n) => !Number.isNaN(n))},
                })
              }
              options={(groups ?? []).map((g) => ({value: String(g.id), label: g.name}))}
              placeholder="Pick groups"
              className="w-full"
            />
          </div>
          <form.AppField name="minSignupsForBold">
            {(f) => (
              <f.TextField
                label="Bold threshold (signups)"
                description="Roster names with fewer than this many signups render bold. Default 3."
                inputMode="numeric"
                className="w-24"
              />
            )}
          </form.AppField>
          <FairBoothFooterEditor
            label="Grid page footer"
            blocks={settings.fairBooth.gridPageFooterBlocks}
            onSave={(blocks) => saveType(queryClient, {fairBooth: {gridPageFooterBlocks: blocks}})}
          />
          <FairBoothFooterEditor
            label="Roster page footer"
            blocks={settings.fairBooth.rosterPageFooterBlocks}
            onSave={(blocks) => saveType(queryClient, {fairBooth: {rosterPageFooterBlocks: blocks}})}
          />
          <form.AppField name="personalShiftsIntro">
            {(f) => (
              <f.TextareaField
                label='"Your Shifts" card copy'
                description="Shown under the person's name on the shifts image you export or text them. Reword “let me know” here if you want it to name someone."
                rows={4}
              />
            )}
          </form.AppField>
          <form.AppField name="reminderSendTime">
            {(f) => (
              <f.TextField
                label="Reminder send time"
                description="What time the nightly “you're up next” texts go out, the evening before each fair day. Changing this re-times every reminder still waiting to send."
                type="time"
                className="w-32"
              />
            )}
          </form.AppField>
        </CardContent>
      </Card>
    </div>
  )
}
