import {useAppForm} from '@/components/form/app-form'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {Label} from '@/components/ui/label'
import {PageSpinner} from '@/components/ui/spinner'
import {schedulesQueries} from '@/lib/queries/schedules'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {NotesBlockEditor} from './notes-block-editor'
import {saveType} from './shared'

// Defaults used only when there is no previous edition to copy forward from.
export function SundaySchoolDefaultsPane() {
  const queryClient = useQueryClient()
  const {data: settings} = useQuery(schedulesQueries.settings())
  if (!settings) return <PageSpinner />

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Page 1 heading</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-2">
            <Checkbox
              id="workers-notes-logo-header"
              className="mt-1"
              checked={settings.workersNotes.useLogoHeader}
              onCheckedChange={(v) => saveType(queryClient, {workersNotes: {useLogoHeader: v === true}})}
            />
            <Label htmlFor="workers-notes-logo-header" className="cursor-pointer text-sm font-normal">
              <span className="block font-medium">Use the schedule logo</span>
              <span className="text-muted-foreground block text-xs">
                Page 1 heads with the logo from Settings &rarr; General instead of the church name typed below. The
                &ldquo;FOUR-MONTH WORKERS&rsquo; NOTES&rdquo; line stays either way.
              </span>
            </Label>
          </div>
          <ChurchNameForm
            churchName={settings.workersNotes.churchName}
            disabled={settings.workersNotes.useLogoHeader}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Default bullets</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-muted-foreground text-sm">
            Seeds the bullet list of a <em>first</em> edition only. Every later edition copies its bullets forward from
            the one before it, so wording you tune on a real edition carries on by itself.
          </p>
          <NotesBlockEditor
            blocks={settings.workersNotes.defaultBlocks.map((b) => ({
              kind: b.kind,
              text: b.text,
              bold: Boolean(b.bold),
            }))}
            onSave={(blocks) => saveType(queryClient, {workersNotes: {defaultBlocks: blocks}})}
          />
        </CardContent>
      </Card>
    </div>
  )
}

/** The church name, saved when the field is left with a change. */
function ChurchNameForm({churchName, disabled}: {churchName: string; disabled: boolean}) {
  const queryClient = useQueryClient()
  const form = useAppForm({
    defaultValues: {churchName},
    listeners: {onBlur: ({formApi}) => void formApi.handleSubmit()},
    onSubmit: ({value}) => {
      if (value.churchName !== churchName) return saveType(queryClient, {workersNotes: {churchName: value.churchName}})
    },
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="churchName">{(f) => <f.TextField label="Church name" disabled={disabled} />}</form.AppField>
    </form>
  )
}
