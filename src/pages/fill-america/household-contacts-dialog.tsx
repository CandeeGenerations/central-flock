import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {PersonPicker} from '@/components/ui/person-picker'
import {type Household, setHouseholdContacts} from '@/lib/fill-america-api'
import {peopleQueries} from '@/lib/queries/people'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQueryClient} from '@tanstack/react-query'
import {X} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

type Contact = Household['contacts'][number]

/**
 * Picks the Contacts who get a Household's texts, any number of them. Mount only while open: the
 * list is seeded from the household at mount and saved as a whole.
 */
export function HouseholdContactsDialog({household, onClose}: {household: Household; onClose: () => void}) {
  const qc = useQueryClient()
  const [contacts, setContacts] = useState<Contact[]>(household.contacts)

  const add = async (id: number | null) => {
    if (id == null || contacts.some((c) => c.id === id)) return
    const p = await qc.fetchQuery(peopleQueries.detail(id))
    const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unknown'
    setContacts((list) => [...list, {id, name}].toSorted((a, b) => a.name.localeCompare(b.name)))
  }

  const save = useMutation({
    mutationFn: () =>
      setHouseholdContacts(
        household.id,
        contacts.map((c) => c.id),
      ),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.fillAmericaHouseholds()})
      qc.invalidateQueries({queryKey: queryKeys.fillAmericaNonReporters()})
      toast.success('Contacts saved')
      onClose()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Save failed'),
  })

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{household.name} contacts</DialogTitle>
          <DialogDescription>
            Who gets this household&rsquo;s reminder texts. Headcount still comes from the roster.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {contacts.length > 0 ? (
            <ul className="divide-y rounded-2xl border">
              {contacts.map((c) => (
                <li key={c.id} className="flex items-center justify-between px-3 py-1.5 text-sm">
                  {c.name}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${c.name}`}
                    onClick={() => setContacts((list) => list.filter((x) => x.id !== c.id))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">No contacts yet, so this household can&rsquo;t be texted.</p>
          )}
          <div className="space-y-2">
            <Label>Add a contact</Label>
            <PersonPicker value={null} onChange={(id) => void add(id)} placeholder="Search people..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? 'Saving...' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
