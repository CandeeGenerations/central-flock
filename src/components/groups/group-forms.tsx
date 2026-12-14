import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {DialogFooter} from '@/components/ui/dialog'
import {type Group, createGroup, updateGroup} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {Save} from 'lucide-react'
import {toast} from 'sonner'
import {z} from 'zod'

export const groupSchema = z.object({
  name: z.string().trim().min(1, 'Give the group a name'),
  description: z.string(),
})

/** The Create Group form, mounted with the dialog so it starts empty each time. */
export function CreateGroupForm({onDone}: {onDone: () => void}) {
  const queryClient = useQueryClient()
  const createMutation = useMutation({
    mutationFn: (value: z.infer<typeof groupSchema>) =>
      createGroup({name: value.name.trim(), description: value.description.trim() || undefined}),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      onDone()
      toast.success('Group created')
    },
    onError: (err: Error) => toast.error(err.message),
  })
  const form = useAppForm({
    defaultValues: {name: '', description: ''},
    validators: {onChange: groupSchema},
    onSubmit: ({value}) => createMutation.mutateAsync(value).catch(() => {}),
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-3">
        <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
        <form.AppField name="description">
          {(field) => <field.TextField label="Description (optional)" />}
        </form.AppField>
      </div>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton pendingLabel="Creating...">Create</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}

/** The group page's editor for name and description. */
export function GroupEditForm({group, onDone}: {group: Group; onDone: () => void}) {
  const queryClient = useQueryClient()
  const updateMutation = useMutation({
    mutationFn: (value: z.infer<typeof groupSchema>) =>
      updateGroup(group.id, {name: value.name.trim(), description: value.description.trim()}),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.group(group.id)})
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      onDone()
      toast.success('Group updated')
    },
    onError: (err: Error) => toast.error(err.message),
  })
  const form = useAppForm({
    defaultValues: {name: group.name, description: group.description ?? ''},
    validators: {onChange: groupSchema},
    onSubmit: ({value}) => updateMutation.mutateAsync(value).catch(() => {}),
  })

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
      <form.AppField name="description">{(field) => <field.TextField label="Description" />}</form.AppField>
      <div className="flex gap-2">
        <form.AppForm>
          <form.SubmitButton>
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
