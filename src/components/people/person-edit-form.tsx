import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {type Person, updatePerson} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {Save} from 'lucide-react'
import {toast} from 'sonner'

import {PersonFields, personFormSchema, personFormValues, personFromForm} from './person-form'

/** The person page's editor: every person field, then Save / Cancel. */
export function PersonEditForm({person, onDone}: {person: Person; onDone: () => void}) {
  const queryClient = useQueryClient()
  const updateMutation = useMutation({
    mutationFn: (data: Partial<Person>) => updatePerson(person.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.person(person.id)})
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      onDone()
      toast.success('Person updated')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const form = useAppForm({
    defaultValues: personFormValues(person),
    validators: {onChange: personFormSchema},
    onSubmit: ({value}) => updateMutation.mutateAsync(personFromForm(value, 'update')).catch(() => {}),
  })

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <PersonFields form={form} full layout="page" />
      <div className="flex gap-2">
        <form.AppForm>
          <form.SubmitButton pendingLabel="Saving...">
            <Save className="h-4 w-4 mr-1" />
            Save
          </form.SubmitButton>
        </form.AppForm>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
