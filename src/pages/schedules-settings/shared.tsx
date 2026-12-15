import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {Textarea} from '@/components/ui/textarea'
import {useFormSavedCopy} from '@/hooks/use-form-saved-copy'
import {type GroupWithMembers} from '@/lib/api'
import {isEnterKey} from '@/lib/keyboard'
import {groupsQueries} from '@/lib/queries/groups'
import {schedulesQueries} from '@/lib/queries/schedules'
import {
  type FooterBlock,
  type Household,
  type SchedulesSettings,
  createHousehold,
  deleteHousehold,
  schedulesKeys,
  updateHousehold,
  updateSchedulesSettings,
} from '@/lib/schedules-api'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQueries, useQuery, useQueryClient} from '@tanstack/react-query'
import {ArrowDown, ArrowUp, Plus, Trash2, Users} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

// Shared building blocks for the Schedules Settings sections. Extracted from the
// former single-scroll settings page when it became a left rail of routed
// sections; the components themselves are unchanged.

/** The footer blocks list (quote, note, spacer) with reorder, remove and add buttons. */
function FooterBlocksList({value, onChange}: {value: FooterBlock[]; onChange: (next: FooterBlock[]) => void}) {
  const update = (i: number, patch: Partial<FooterBlock>) =>
    onChange(value.map((x, idx) => (idx === i ? {...x, ...patch} : x)))
  const swap = (i: number, j: number) => {
    const next = [...value]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  const add = (kind: FooterBlock['kind']) => onChange([...value, {kind, text: ''}])
  return (
    <>
      <div className="space-y-2">
        {value.map((b, i) => (
          <div key={i} className="bg-muted/30 flex items-start gap-2 rounded border p-2">
            <Select value={b.kind} onValueChange={(v) => update(i, {kind: v as FooterBlock['kind']})}>
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="quote">Quote</SelectItem>
                <SelectItem value="note">Note</SelectItem>
                <SelectItem value="spacer">Spacer</SelectItem>
              </SelectContent>
            </Select>
            {b.kind === 'spacer' ? (
              <div className="text-muted-foreground flex-1 self-center text-xs">— blank line —</div>
            ) : (
              <Textarea
                value={b.text}
                onChange={(e) => update(i, {text: e.target.value})}
                rows={2}
                className="flex-1"
              />
            )}
            <div className="flex flex-col gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                disabled={i === 0}
                onClick={() => swap(i - 1, i)}
              >
                <ArrowUp className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                disabled={i === value.length - 1}
                onClick={() => swap(i, i + 1)}
              >
                <ArrowDown className="h-3 w-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => onChange(value.filter((_, idx) => idx !== i))}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => add('note')}>
          <Plus className="mr-1 h-3 w-3" /> Note
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => add('quote')}>
          <Plus className="mr-1 h-3 w-3" /> Quote
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => add('spacer')}>
          <Plus className="mr-1 h-3 w-3" /> Spacer
        </Button>
      </div>
    </>
  )
}

export function FairBoothFooterEditor({
  label,
  blocks,
  onSave,
}: {
  label: string
  blocks: FooterBlock[]
  onSave: (blocks: FooterBlock[]) => Promise<void> | void
}) {
  const form = useAppForm({
    defaultValues: {blocks},
    onSubmit: ({value}) => onSave(value.blocks),
  })
  const dirty = useFormSavedCopy(form, {blocks})
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <Label className="text-sm font-medium">{label}</Label>
      <form.Field name="blocks">
        {(f) => <FooterBlocksList value={f.state.value} onChange={f.handleChange} />}
      </form.Field>
      <div className="flex justify-end">
        <form.AppForm>
          <form.SubmitButton size="sm" disabled={!dirty}>
            Save
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  )
}

export async function saveType(
  queryClient: ReturnType<typeof useQueryClient>,
  body: Parameters<typeof updateSchedulesSettings>[0],
) {
  try {
    await updateSchedulesSettings(body)
    queryClient.invalidateQueries({queryKey: schedulesKeys.settings})
    toast.success('Saved')
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Save failed')
  }
}

// ── Title + Footer Blocks editor ────────────────────────────────────────

interface TypeDefaultsCardProps {
  titleLabel: string
  titlePrefix: string
  footerBlocks: FooterBlock[]
  // Rendered between the title prefix and the footer-blocks editor — used to
  // tuck type-specific config (nursery worker counts, special music singer
  // pool) above the footer per UX preference.
  middleSlot?: React.ReactNode
  onSave: (
    patch:
      | Partial<SchedulesSettings['nursery']>
      | Partial<SchedulesSettings['specialMusic']>
      | Partial<SchedulesSettings['musicSchedule']>,
  ) => Promise<void> | void
}

export function TypeDefaultsCard({titleLabel, titlePrefix, footerBlocks, middleSlot, onSave}: TypeDefaultsCardProps) {
  const form = useAppForm({
    defaultValues: {titlePrefix, footerBlocks},
    onSubmit: ({value}) => onSave(value),
  })
  // Reseeds after a save's refetch changes the upstream defaults.
  const dirty = useFormSavedCopy(form, {titlePrefix, footerBlocks})
  const isSubmitting = useSelector(form.store, (s) => s.isSubmitting)

  // A <div>, not a <form>: the middle slot can hold a form of its own, and forms can't nest.
  return (
    <div className="space-y-4">
      <form.AppField name="titlePrefix">{(f) => <f.TextField label={titleLabel} />}</form.AppField>

      {middleSlot}

      <div className="space-y-2">
        <Label className="text-sm font-medium">Footer blocks</Label>
        <form.Field name="footerBlocks">
          {(f) => <FooterBlocksList value={f.state.value} onChange={f.handleChange} />}
        </form.Field>
      </div>

      <div className="flex justify-end">
        <Button type="button" disabled={!dirty || isSubmitting} onClick={() => void form.handleSubmit()}>
          {isSubmitting ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}

// ── Households editor ──────────────────────────────────────────────────

export function HouseholdsSection({singerGroupIds}: {singerGroupIds: number[]}) {
  const queryClient = useQueryClient()
  const {data: households} = useQuery(schedulesQueries.households())
  const groupQueries = useQueries({
    queries: singerGroupIds.map((gid) => groupsQueries.detail(gid)),
  })
  const singerPool: {id: number; firstName: string | null; lastName: string | null}[] = [
    ...new Map(
      groupQueries
        .flatMap((q) => (q.data as GroupWithMembers | undefined)?.members ?? [])
        .map((m) => [m.id, {id: m.id, firstName: m.firstName, lastName: m.lastName}]),
    ).values(),
  ].sort((a, b) => (a.firstName ?? '').localeCompare(b.firstName ?? ''))

  const takenPersonIds = new Set((households ?? []).flatMap((h) => h.members.map((m) => m.personId)))

  const [adding, setAdding] = useState(false)

  const createMut = useMutation({
    mutationFn: ({ids, name}: {ids: number[]; name: string}) => createHousehold(ids, name || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: schedulesKeys.households})
      setAdding(false)
      toast.success('Household created')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
  })

  const renameMut = useMutation({
    mutationFn: ({id, name}: {id: number; name: string}) => updateHousehold(id, {name}),
    onSuccess: () => queryClient.invalidateQueries({queryKey: schedulesKeys.households}),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteHousehold(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: schedulesKeys.households})
      toast.success('Household removed')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
  })

  const available = singerPool.filter((p) => !takenPersonIds.has(p.id))

  return (
    <div className="space-y-3 border-t pt-4">
      <div>
        <Label className="text-sm font-medium">Households</Label>
        <p className="text-muted-foreground text-xs">
          People in the same household share one highlighted page when exporting PDFs.
        </p>
      </div>

      {(households ?? []).length > 0 && (
        <div className="space-y-1.5">
          {(households ?? []).map((h) => (
            <HouseholdRow
              key={h.id}
              household={h}
              onRename={renameMut.mutate}
              onDelete={deleteMut.mutate}
              busy={deleteMut.isPending}
            />
          ))}
        </div>
      )}

      {adding ? (
        <NewHouseholdForm
          people={available}
          pending={createMut.isPending}
          onCreate={(v) => createMut.mutateAsync(v).catch(() => {})}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)} disabled={available.length < 2}>
          <Plus className="mr-1 h-3 w-3" /> Add Household
        </Button>
      )}
    </div>
  )
}

const householdSchema = z.object({
  ids: z.array(z.string()).min(2, 'Pick at least two people'),
  name: z.string(),
})

/** Pick two or more singers and an optional name. Mounted when Add Household opens, so it starts empty. */
function NewHouseholdForm({
  people,
  pending,
  onCreate,
  onCancel,
}: {
  people: {id: number; firstName: string | null; lastName: string | null}[]
  pending: boolean
  onCreate: (v: {ids: number[]; name: string}) => Promise<unknown>
  onCancel: () => void
}) {
  const form = useAppForm({
    defaultValues: {ids: [] as string[], name: ''},
    validators: {onChange: householdSchema},
    onSubmit: ({value}) => onCreate({ids: value.ids.map(Number), name: value.name.trim()}),
  })
  return (
    <form
      className="space-y-2 rounded border p-3"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="ids">
        {(f) => (
          <f.MultiSelectField
            options={people.map((p) => ({
              value: String(p.id),
              label: [p.firstName, p.lastName].filter(Boolean).join(' ') || `Person ${p.id}`,
            }))}
            placeholder="Pick members"
            className="w-full"
          />
        )}
      </form.AppField>
      <form.AppField name="name">
        {(f) => (
          <f.TextField
            aria-label="Household name"
            placeholder="Household name (e.g. Tyler & Carissa)"
            className="text-sm"
          />
        )}
      </form.AppField>
      <div className="flex gap-2">
        <form.AppForm>
          <form.SubmitButton size="sm" disabled={pending} pendingLabel="Creating...">
            Create
          </form.SubmitButton>
        </form.AppForm>
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function HouseholdRow({
  household,
  onRename,
  onDelete,
  busy,
}: {
  household: Household
  onRename: (v: {id: number; name: string}) => void
  onDelete: (id: number) => void
  busy: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(household.name)

  return (
    <div className="bg-muted/30 flex items-center gap-2 rounded border px-3 py-2">
      <Users className="text-muted-foreground h-4 w-4 shrink-0" />
      {editing ? (
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            if (name.trim() && name.trim() !== household.name) onRename({id: household.id, name: name.trim()})
            setEditing(false)
          }}
          onKeyDown={(e) => {
            if (isEnterKey(e)) (e.target as HTMLInputElement).blur()
            if (e.key === 'Escape') {
              setName(household.name)
              setEditing(false)
            }
          }}
          className="h-7 flex-1 text-sm"
          autoFocus
        />
      ) : (
        <Button
          type="button"
          variant="link"
          size="inline"
          className="min-w-0 flex-1 justify-start text-left text-sm text-foreground"
          onClick={() => setEditing(true)}
        >
          <span className="truncate">
            {household.name || household.members.map((m) => m.firstName || 'Unknown').join(' & ')}
          </span>
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0"
        onClick={() => onDelete(household.id)}
        disabled={busy}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  )
}
