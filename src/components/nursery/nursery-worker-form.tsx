import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import type {NurseryWorker, ServiceConfig} from '@/lib/nursery-api'
import {useSelector} from '@tanstack/react-form'
import {z} from 'zod'

interface WorkerFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (data: {
    personId: number
    name: string | null
    maxPerMonth: number
    allowMultiplePerDay: boolean
    services: {serviceTimeId: number; maxPerMonth: number | null}[]
  }) => void
  worker?: NurseryWorker | null
  // Eligible services come from the app's Service Times. See docs/adr/0025.
  serviceConfig: ServiceConfig[]
  isPending?: boolean
}

type ServiceRow = {serviceTimeId: number; enabled: boolean; maxPerMonth: string}

const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max, message)

const workerSchema = z.object({
  personId: z
    .number()
    .nullable()
    .refine((v) => v != null, 'Pick a contact'),
  name: z.string(),
  maxPerMonth: wholeNumber(1, 20, 'Enter 1 to 20'),
  allowMultiplePerDay: z.boolean(),
  services: z.array(
    z
      .object({serviceTimeId: z.number(), enabled: z.boolean(), maxPerMonth: z.string()})
      // Only a ticked service's limit is checked: an unticked row's box is hidden and isn't saved.
      .superRefine((row, ctx) => {
        const v = row.maxPerMonth.trim()
        if (!row.enabled || v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 10)) return
        ctx.addIssue({code: 'custom', path: ['maxPerMonth'], message: 'Enter 1 to 10, or leave it blank'})
      }),
  ),
})

function buildServiceState(list: ServiceConfig[], w?: NurseryWorker | null): ServiceRow[] {
  return list.map((svc) => {
    const existing = w?.services.find((s) => s.serviceTimeId === svc.serviceTimeId)
    return {serviceTimeId: svc.serviceTimeId, enabled: !!existing, maxPerMonth: existing?.maxPerMonth?.toString() || ''}
  })
}

export function NurseryWorkerForm({open, onOpenChange, ...props}: WorkerFormProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{props.worker ? 'Edit Worker' : 'Add Worker'}</DialogTitle>
        </DialogHeader>
        {/* Mounted with the dialog, so it starts from the worker (or blank) each time it opens. */}
        {open ? <WorkerFields {...props} onCancel={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function WorkerFields({
  onSave,
  worker,
  serviceConfig,
  isPending,
  onCancel,
}: Omit<WorkerFormProps, 'open' | 'onOpenChange'> & {onCancel: () => void}) {
  const allServices = serviceConfig.filter((s) => s.active).sort((a, b) => a.sortOrder - b.sortOrder)

  const form = useAppForm({
    defaultValues: {
      personId: worker?.personId ?? null,
      name: worker?.name || '',
      maxPerMonth: String(worker?.maxPerMonth ?? 4),
      allowMultiplePerDay: worker?.allowMultiplePerDay ?? false,
      services: buildServiceState(allServices, worker),
    } as z.input<typeof workerSchema>,
    validators: {onChange: workerSchema},
    onSubmit: ({value}) => {
      if (value.personId == null) return
      onSave({
        personId: value.personId,
        name: value.name.trim() ? value.name.trim() : null,
        maxPerMonth: Number(value.maxPerMonth),
        allowMultiplePerDay: value.allowMultiplePerDay,
        services: value.services
          .filter((row) => row.enabled)
          .map((row) => ({
            serviceTimeId: row.serviceTimeId,
            maxPerMonth: row.maxPerMonth.trim() ? Number(row.maxPerMonth) : null,
          })),
      })
    },
  })
  const services = useSelector(form.store, (s) => s.values.services)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
      className="space-y-4"
    >
      <form.AppField name="personId">
        {(f) => (
          <f.PersonField
            label="Contact"
            description="A nursery worker is always a contact — that is what lets us catch her being scheduled to sing during a service she is working."
            placeholder="Select contact..."
          />
        )}
      </form.AppField>

      <form.AppField name="name">
        {(f) => <f.TextField label="Prints as (optional)" placeholder="Leave blank to use the contact's name" />}
      </form.AppField>

      <form.AppField name="maxPerMonth">
        {(f) => <f.TextField label="Max times per month" inputMode="numeric" />}
      </form.AppField>

      <form.AppField name="allowMultiplePerDay">
        {(f) => <f.CheckboxField id="allowMultiple" label="Allow multiple services on the same day" />}
      </form.AppField>

      <div className="space-y-3">
        <Label>Eligible Services</Label>
        {allServices.map((svc, i) => (
          <div key={svc.serviceTimeId} className="flex items-start gap-3">
            <form.AppField name={`services[${i}].enabled`}>
              {(f) => (
                <div className="flex flex-1 items-center gap-3 pt-1.5">
                  <Checkbox
                    id={`svc-${svc.serviceTimeId}`}
                    checked={f.state.value ?? false}
                    onCheckedChange={(c) => f.handleChange(c === true)}
                  />
                  <Label htmlFor={`svc-${svc.serviceTimeId}`} className="text-sm flex-1">
                    {svc.label}
                  </Label>
                </div>
              )}
            </form.AppField>
            {services[i]?.enabled && (
              <form.AppField name={`services[${i}].maxPerMonth`}>
                {(f) => (
                  <f.TextField
                    aria-label={`${svc.label} max per month`}
                    inputMode="numeric"
                    placeholder="No limit"
                    className="w-24 h-8 text-xs"
                  />
                )}
              </form.AppField>
            )}
          </div>
        ))}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton disabled={isPending}>{isPending ? 'Saving...' : 'Save'}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
