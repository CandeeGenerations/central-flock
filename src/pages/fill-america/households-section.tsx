import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {ConfirmButton} from '@/components/ui/confirm-button'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {PageSpinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {
  type Household,
  createHousehold,
  deleteHousehold,
  reorderHouseholds,
  setHouseholdContacts,
  updateHousehold,
} from '@/lib/fill-america-api'
import {fillAmericaQueries, invalidateFillAmericaTotals} from '@/lib/queries/fill-america'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {ArrowDown, ArrowUp, Pencil, Plus, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

import {type HouseholdContact, HouseholdDialog} from './household-dialog'

export function FillAmericaHouseholdsSection() {
  const qc = useQueryClient()
  const {data: departments, isLoading} = useQuery(fillAmericaQueries.households(true))

  const [editing, setEditing] = useState<Household | null>(null)
  const [creating, setCreating] = useState(false)

  // A household name shows on every campaign roster and dashboard leaderboard it
  // appears on, so those caches go too.
  const invalidate = () => {
    qc.invalidateQueries({queryKey: queryKeys.fillAmericaHouseholds()})
    invalidateFillAmericaTotals(qc)
  }

  const saveMutation = useMutation({
    mutationFn: async (data: {id?: number; name: string; contacts: HouseholdContact[]}) => {
      const saved = data.id ? await updateHousehold(data.id, {name: data.name}) : await createHousehold(data.name)
      await setHouseholdContacts(
        saved.id,
        data.contacts.map((c) => c.id),
      )
    },
    onSuccess: () => {
      invalidate()
      qc.invalidateQueries({queryKey: queryKeys.fillAmericaNonReporters()})
      setEditing(null)
      setCreating(false)
      toast.success('Household saved')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Save failed'),
  })

  const toggleMutation = useMutation({
    mutationFn: ({id, active}: {id: number; active: boolean}) => updateHousehold(id, {active}),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Update failed'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteHousehold(id),
    onSuccess: () => {
      invalidate()
      toast.success('Household deleted')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Delete failed'),
  })

  const reorderMutation = useMutation({
    mutationFn: (ids: number[]) => reorderHouseholds(ids),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Reorder failed'),
  })

  function move(index: number, dir: -1 | 1) {
    if (!departments) return
    const ids = departments.map((d) => d.id)
    const j = index + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    reorderMutation.mutate(ids)
  }

  if (isLoading) return <PageSpinner />
  const list = departments ?? []

  const column = dataTableColumns<(typeof list)[number]>()
  const columns = column.columns([
    column.display({
      id: 'order',
      header: 'Order',
      meta: {headerClassName: 'w-20'},
      cell: ({row}) => {
        const i = row.index
        return (
          <div className="flex gap-0.5">
            <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" disabled={i === list.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown className="h-4 w-4" />
            </Button>
          </div>
        )
      },
    }),
    column.display({
      id: 'name',
      header: 'Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const d = row.original
        return d.name
      },
    }),
    column.display({
      id: 'contacts',
      header: 'Texts go to',
      cell: ({row}) => <ContactNames names={row.original.contacts.map((c) => c.name)} />,
    }),
    column.display({
      id: 'campaigns',
      header: 'Campaigns',
      meta: {headerClassName: 'text-center', cellClassName: 'text-muted-foreground text-center tabular-nums'},
      cell: ({row}) => {
        const d = row.original
        return d.campaignCount
      },
    }),
    column.display({
      id: 'totalTracts',
      header: 'Total tracts',
      meta: {headerClassName: 'text-right', cellClassName: 'text-muted-foreground text-right tabular-nums'},
      cell: ({row}) => {
        const d = row.original
        return d.totalTracts.toLocaleString()
      },
    }),
    column.display({
      id: 'active',
      header: 'Active',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center'},
      cell: ({row}) => {
        const d = row.original
        return (
          <Button variant="ghost" size="sm" onClick={() => toggleMutation.mutate({id: d.id, active: !d.active})}>
            {d.active ? 'Active' : 'Retired'}
          </Button>
        )
      },
    }),
    column.display({
      id: 'col5',
      header: '',
      meta: {headerClassName: 'w-24'},
      cell: ({row}) => {
        const d = row.original
        return (
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" onClick={() => setEditing(d)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <ConfirmButton
              variant="ghost"
              size="icon"
              disabled={d.campaignCount > 0}
              title={d.campaignCount > 0 ? 'Retire instead — it is on a campaign roster' : 'Delete'}
              armedLabel="Delete?"
              onConfirm={() => deleteMutation.mutate(d.id)}
            >
              <Trash2 className="h-4 w-4" />
            </ConfirmButton>
          </div>
        )
      },
    }),
  ])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          The families and individuals Fill America tracts are recorded against. Reused by every campaign, which is what
          lets a household&rsquo;s totals span four years. Headcount is not here &mdash; it is stored per campaign,
          because families grow. Its contacts are who gets its reminder texts.
        </p>
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Household
        </Button>
      </div>

      <Card size="sm">
        <div className="overflow-x-auto">
          <DataTable
            data={list}
            columns={columns}
            getRowId={(d) => String(d.id)}
            rowClassName={(tableRow) => {
              const d = tableRow.original
              return d.active ? '' : 'opacity-50'
            }}
            emptyMessage="No households yet. Add one to get started."
          />
        </div>
      </Card>

      {(creating || editing) && (
        <HouseholdDialog
          initial={editing}
          pending={saveMutation.isPending}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
          onSave={(v) => saveMutation.mutate(editing ? {id: editing.id, ...v} : v)}
        />
      )}
    </div>
  )
}

/** A household's contacts: up to two by name, more as "+ N more" with the whole list in a tooltip. */
function ContactNames({names}: {names: string[]}) {
  if (names.length === 0) return <span className="text-muted-foreground">None</span>
  if (names.length <= 2) return <>{names.join(', ')}</>
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="underline decoration-dotted cursor-default">
            {names[0]}, {names[1]} + {names.length - 2} more
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <div className="text-sm">
            {names.map((name, i) => (
              <div key={i}>{name}</div>
            ))}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
