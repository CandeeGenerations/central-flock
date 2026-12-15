import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Spinner} from '@/components/ui/spinner'
import {type ChainRepair, type ChainRepairReason, applyChainRepairs} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {Wrench} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

const pad3 = (n: number) => String(n).padStart(3, '0')

const REASON_LABEL: Record<ChainRepairReason, string> = {
  root: 'root',
  sibling: 'earlier revisit',
  verse: 'verse match',
}

/** Verse matches are the guesses; root and sibling fixes follow from the chains themselves. */
const REASON_VARIANT: Record<ChainRepairReason, 'secondary' | 'outline'> = {
  root: 'secondary',
  sibling: 'secondary',
  verse: 'outline',
}

/** The Audit page's "Fix chains" button: previews every chain fix the audit calls for, then writes the checked ones. */
export function ChainRepairButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Wrench className="h-3.5 w-3.5" />
        Fix chains
      </Button>
      {open && <ChainRepairDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function ChainRepairDialog({onClose}: {onClose: () => void}) {
  const qc = useQueryClient()
  const {data: plan, isLoading} = useQuery({...devotionsQueries.chainRepairs(), refetchOnMount: 'always'})
  // Unchecked revisits; everything starts checked.
  const [excluded, setExcluded] = useState<Set<number>>(() => new Set())

  const chosen = (plan?.repairs ?? []).filter((r) => !excluded.has(r.id))

  const apply = useMutation({
    mutationFn: () => applyChainRepairs(chosen.map(({id, oldChain, newChain}) => ({id, oldChain, newChain}))),
    onSuccess: ({applied, stale}) => {
      qc.invalidateQueries({queryKey: queryKeys.devotionAudit})
      qc.invalidateQueries({queryKey: queryKeys.devotions})
      for (const id of applied) {
        qc.invalidateQueries({queryKey: queryKeys.devotion(id)})
        qc.invalidateQueries({queryKey: queryKeys.devotionChainAudit(id)})
      }
      toast.success(
        `Fixed ${applied.length} chain${applied.length === 1 ? '' : 's'}` +
          (stale.length > 0 ? `; ${stale.length} changed since the preview and were left alone` : ''),
      )
      onClose()
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to fix chains'),
  })

  const toggle = (id: number, checked: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (checked) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Fix revisit chains</DialogTitle>
          <DialogDescription>
            Adds what each chain is missing: the original when it ends at a revisit, earlier revisits of the same
            original, and earlier devotions of the same lineage on the same verse. Ignored numbers and other lineages
            are never added. Uncheck anything that looks wrong.
          </DialogDescription>
        </DialogHeader>

        {isLoading || !plan ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-4 overflow-auto">
            {plan.repairs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing to fix automatically.</p>
            ) : (
              <ul className="divide-y rounded-md border">
                {plan.repairs.map((r) => (
                  <RepairRow key={r.id} repair={r} checked={!excluded.has(r.id)} onChange={(c) => toggle(r.id, c)} />
                ))}
              </ul>
            )}
            {plan.skipped.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Left for you ({plan.skipped.length})</p>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {plan.skipped.map((s) => (
                    <li key={s.id}>
                      <Link to="/devotions/$id" params={{id: String(s.id)}} className="text-primary hover:underline">
                        #{pad3(s.number)}
                      </Link>{' '}
                      {s.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => apply.mutate()} disabled={chosen.length === 0 || apply.isPending}>
            {apply.isPending && <Spinner size="sm" />}
            Fix {chosen.length} chain{chosen.length === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RepairRow({
  repair,
  checked,
  onChange,
}: {
  repair: ChainRepair
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <li className="flex items-start gap-3 p-3">
      <Checkbox
        className="mt-0.5"
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        aria-label={`Fix #${pad3(repair.number)}`}
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <Link
            to="/devotions/$id"
            params={{id: String(repair.id)}}
            className="font-medium text-primary hover:underline"
          >
            #{pad3(repair.number)}
          </Link>
          <span className="text-muted-foreground">{repair.bibleReference ?? '—'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {repair.newChain.map((n) => {
            const added = repair.added.find((a) => a.number === n)
            return added ? (
              <Badge
                key={n}
                variant={REASON_VARIANT[added.reason]}
                className="text-xs"
                title={REASON_LABEL[added.reason]}
              >
                + #{pad3(n)} <span className="font-normal opacity-70">{REASON_LABEL[added.reason]}</span>
              </Badge>
            ) : (
              <Badge key={n} variant="outline" className="text-xs text-muted-foreground">
                #{pad3(n)}
              </Badge>
            )
          })}
        </div>
      </div>
    </li>
  )
}
