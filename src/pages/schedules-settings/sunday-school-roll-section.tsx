import {useAppForm} from '@/components/form/app-form'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {PageSpinner} from '@/components/ui/spinner'
import {useFormSavedCopy} from '@/hooks/use-form-saved-copy'
import {schedulesQueries} from '@/lib/queries/schedules'
import {schedulesKeys, updateSchedulesSettings} from '@/lib/schedules-api'
import {rollSheetTitle} from '@/lib/sunday-school-roll-core'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

export function SundaySchoolRollSettingsSection() {
  const {data: settings} = useQuery(schedulesQueries.settings())
  if (!settings) return <PageSpinner />

  return (
    <div className="max-w-2xl space-y-4">
      <PrintedTitleCard titlePrefix={settings.sundaySchoolRoll.titlePrefix} />

      <Card>
        <CardHeader>
          <CardTitle>Classes &amp; Names</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            There is nothing to configure here on purpose. A class label and its list of names live on the roll itself,
            and a new roll copies the last one &mdash; so classes and rosters carry forward by copying, not by a
            settings list.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function PrintedTitleCard({titlePrefix}: {titlePrefix: string}) {
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (prefix: string) => updateSchedulesSettings({sundaySchoolRoll: {titlePrefix: prefix}}),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: schedulesKeys.settings})
      toast.success('Saved')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to save'),
  })
  const form = useAppForm({
    defaultValues: {titlePrefix},
    onSubmit: ({value}) => save.mutateAsync(value.titlePrefix).catch(() => {}),
  })
  const dirty = useFormSavedCopy(form, {titlePrefix})
  const prefix = useSelector(form.store, (s) => s.values.titlePrefix)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Printed Title</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
        >
          <p className="text-muted-foreground text-sm">
            Leads the title line on every Roll Sheet. The rest &mdash; year, quarter, month range and the class name
            &mdash; comes from the roll itself and is never typed. The sheet keeps saying &ldquo;Attendance&rdquo;
            because that is the word the teachers read.
          </p>
          <form.AppField name="titlePrefix">
            {(f) => <f.TextField label="Title prefix" placeholder="Attendance" />}
          </form.AppField>
          <div className="rounded border bg-white p-3 text-center text-sm font-bold text-black">
            {rollSheetTitle(prefix, 2026, 3, '3 yrs - Kindergarten')}
          </div>
          <form.AppForm>
            <form.SubmitButton disabled={!dirty}>Save</form.SubmitButton>
          </form.AppForm>
        </form>
      </CardContent>
    </Card>
  )
}
