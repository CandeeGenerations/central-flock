import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {z} from 'zod'

import {useAppForm} from './app-form'

const nameSchema = z.object({name: z.string().trim().min(1, 'Enter a name')})

/**
 * An Add / Edit dialog whose only field is a name (recorders, departments, Fill America households).
 * The form mounts with the dialog, so it starts from `initialName` each time it opens.
 */
export function NameDialog({
  open,
  title,
  initialName,
  placeholder,
  inputId,
  pending,
  onClose,
  onSave,
}: {
  open: boolean
  title: string
  initialName: string
  placeholder?: string
  inputId: string
  pending: boolean
  onClose: () => void
  onSave: (name: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {open ? (
          <NameForm
            initialName={initialName}
            placeholder={placeholder}
            inputId={inputId}
            pending={pending}
            onClose={onClose}
            onSave={onSave}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function NameForm({
  initialName,
  placeholder,
  inputId,
  pending,
  onClose,
  onSave,
}: Omit<React.ComponentProps<typeof NameDialog>, 'open' | 'title'>) {
  const form = useAppForm({
    defaultValues: {name: initialName},
    validators: {onChange: nameSchema},
    onSubmit: ({value}) => onSave(value.name.trim()),
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="name">
        {(f) => <f.TextField id={inputId} label="Name" placeholder={placeholder} />}
      </form.AppField>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton disabled={pending}>Save</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
