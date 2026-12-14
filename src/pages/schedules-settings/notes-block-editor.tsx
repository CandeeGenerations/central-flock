import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {Label} from '@/components/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {Textarea} from '@/components/ui/textarea'
import {useFormSavedCopy} from '@/hooks/use-form-saved-copy'
import type {BlockKind, WorkersNotesBlock} from '@/lib/workers-notes-api'
import {ArrowDown, ArrowUp, Plus, Trash2} from 'lucide-react'

// Kinds a user can add. `note` is the free-text workhorse; the three
// placeholders render from the edition's own Term, Yearly Theme and Mottos and
// therefore carry no text of their own — which is what stops them going stale
// when a block list is copied forward into the next edition.
const KIND_LABELS: Record<BlockKind, string> = {
  note: 'Bullet (free text)',
  spacer: 'Spacer',
  next_term_forms: 'Placeholder — "Forms for …"',
  growth_plan: 'Placeholder — growth plan',
  month_themes: 'Placeholder — month themes',
}

const PLACEHOLDER_HINTS: Partial<Record<BlockKind, string>> = {
  next_term_forms: 'Renders "Forms for <the next term> will be distributed (as before)." from this edition\'s term.',
  growth_plan: 'Renders "Our growth plan for the year <year> will be: …" from the Yearly Theme.',
  month_themes: 'Renders "Our themes for the next four months are:" plus the four Mottos.',
}

const isPlaceholder = (kind: BlockKind) => kind !== 'note' && kind !== 'spacer'

export function NotesBlockEditor({
  blocks,
  onSave,
  saving,
}: {
  blocks: WorkersNotesBlock[]
  onSave: (blocks: WorkersNotesBlock[]) => void
  saving?: boolean
}) {
  const form = useAppForm({defaultValues: {blocks}, onSubmit: ({value}) => onSave(value.blocks)})
  const dirty = useFormSavedCopy(form, {blocks})

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="blocks">{(f) => <BlockList value={f.state.value} onChange={f.handleChange} />}</form.Field>
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => form.pushFieldValue('blocks', {kind: 'note', text: '', bold: false})}
        >
          <Plus className="mr-1 h-4 w-4" />
          Add bullet
        </Button>
        {dirty && (
          <Button type="submit" size="sm" disabled={saving}>
            Save
          </Button>
        )}
      </div>
    </form>
  )
}

function BlockList({value, onChange}: {value: WorkersNotesBlock[]; onChange: (next: WorkersNotesBlock[]) => void}) {
  const update = (i: number, patch: Partial<WorkersNotesBlock>) =>
    onChange(value.map((b, idx) => (idx === i ? {...b, ...patch} : b)))
  const move = (i: number, delta: number) => {
    const j = i + delta
    if (j < 0 || j >= value.length) return
    const next = [...value]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <>
      {value.map((b, i) => (
        <div key={i} className="bg-muted/30 space-y-2 rounded border p-2">
          <div className="flex items-center gap-2">
            <Select value={b.kind} onValueChange={(v) => update(i, {kind: v as BlockKind, text: ''})}>
              <SelectTrigger className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(KIND_LABELS) as BlockKind[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="ml-auto flex gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => move(i, -1)}
                disabled={i === 0}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => move(i, 1)}
                disabled={i === value.length - 1}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => onChange(value.filter((_, idx) => idx !== i))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
          {b.kind === 'note' ? (
            <>
              <Textarea
                rows={4}
                value={b.text}
                onChange={(e) => update(i, {text: e.target.value})}
                placeholder="Bullet text. Inline markup: *bold*, __italic__, _underline_."
              />
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`block-bold-${i}`}
                  checked={b.bold}
                  onCheckedChange={(v) => update(i, {bold: v === true})}
                />
                <Label htmlFor={`block-bold-${i}`} className="text-muted-foreground cursor-pointer text-xs font-normal">
                  Bold
                </Label>
              </div>
            </>
          ) : isPlaceholder(b.kind) ? (
            <p className="text-muted-foreground text-xs italic">{PLACEHOLDER_HINTS[b.kind]}</p>
          ) : null}
        </div>
      ))}
    </>
  )
}
