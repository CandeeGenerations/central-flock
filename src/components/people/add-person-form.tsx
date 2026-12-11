import {useAppForm} from '@/components/form/app-form'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {DialogFooter} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {SearchInput} from '@/components/ui/search-input'
import {type Group, type Person, createPerson} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {cn} from '@/lib/utils'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {X} from 'lucide-react'
import {useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {PersonFields, personFormSchema, personFormValues, personFromForm} from './person-form'

/** The Add Person dialog's body: the person fields, a group picker and Cancel / Create. */
export function AddPersonForm({groups, onDone}: {groups: Group[] | undefined; onDone: () => void}) {
  const queryClient = useQueryClient()

  const createMutation = useMutation({
    mutationFn: (data: Partial<Person> & {groupIds?: number[]}) => createPerson(data),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      onDone()
      toast.success('Person created')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const form = useAppForm({
    defaultValues: personFormValues(),
    validators: {onChange: personFormSchema},
    onSubmit: ({value}) =>
      createMutation
        .mutateAsync({...personFromForm(value), groupIds: value.groupIds.length > 0 ? value.groupIds : undefined})
        .catch(() => {}),
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-3">
        <PersonFields form={form} full={false} layout="dialog" />
        {groups && groups.length > 0 && (
          <form.Field name="groupIds">
            {(field) => (
              <GroupPicker
                groups={groups}
                selected={new Set(field.state.value)}
                onChange={(next) => field.handleChange([...next])}
              />
            )}
          </form.Field>
        )}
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

function GroupPicker({
  groups,
  selected,
  onChange,
}: {
  groups: Group[]
  selected: Set<number>
  onChange: (next: Set<number>) => void
}) {
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 200})
  const [highlight, setHighlight] = useState(-1)
  const searchRef = useRef<HTMLInputElement>(null)

  const results = useMemo(() => {
    const q = debouncedSearch?.toLowerCase()
    return groups.filter((g) => !selected.has(g.id) && (!q || g.name.toLowerCase().includes(q)))
  }, [debouncedSearch, groups, selected])

  const add = (id: number) => {
    onChange(new Set([...selected, id]))
    setSearch('')
    setHighlight(-1)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((h) => Math.min(h + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((h) => Math.max(h - 1, 0))
    } else if (e.key === 'Enter') {
      // Enter in the group search picks a group; it never submits the form.
      e.preventDefault()
      if (highlight >= 0 && results[highlight]) add(results[highlight].id)
    }
  }

  return (
    <div className="space-y-2">
      <Label>Groups</Label>
      <SearchInput
        ref={searchRef}
        placeholder="Search groups to add..."
        value={search}
        onChange={(v) => {
          setSearch(v)
          setHighlight(-1)
        }}
        onKeyDown={handleKeyDown}
        hideShortcut
      />
      <div className="rounded-xl overflow-hidden bg-popover/70 backdrop-blur-2xl backdrop-saturate-150 shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10">
        <div className="max-h-36 overflow-auto p-1.5">
          {results.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-3">
              {debouncedSearch ? 'No matching groups found' : 'All groups selected'}
            </p>
          ) : (
            results.map((g, i) => (
              <button
                key={g.id}
                ref={i === highlight ? (el) => el?.scrollIntoView({block: 'nearest'}) : undefined}
                type="button"
                className={cn(
                  'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg cursor-pointer text-sm font-medium text-left',
                  i === highlight ? 'bg-foreground/10' : 'hover:bg-foreground/10',
                )}
                onClick={() => {
                  add(g.id)
                  searchRef.current?.focus()
                }}
              >
                <span>{g.name}</span>
                {g.memberCount != null && (
                  <span className="text-muted-foreground ml-auto">
                    {g.memberCount} member{g.memberCount !== 1 ? 's' : ''}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
      {selected.size > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {groups
            .filter((g) => selected.has(g.id))
            .map((g) => (
              <Badge
                key={g.id}
                className="gap-1 cursor-pointer bg-teal-100 text-teal-800 hover:bg-teal-200 dark:bg-teal-900 dark:text-teal-200 dark:hover:bg-teal-800 border-0"
                onClick={() => {
                  const next = new Set(selected)
                  next.delete(g.id)
                  onChange(next)
                }}
              >
                {g.name}
                <X className="h-3 w-3 ml-0.5" />
              </Badge>
            ))}
        </div>
      )}
    </div>
  )
}
