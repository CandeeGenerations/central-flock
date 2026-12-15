import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Spinner} from '@/components/ui/spinner'
import {
  type ChainRepair,
  type ChainRepairPlan,
  type ChainRepairReason,
  applyChainRepairs,
  insertIntoChain,
} from '@/lib/devotion-api'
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
    onSuccess: ({applied, stale, blocked}) => {
      qc.invalidateQueries({queryKey: queryKeys.devotionAudit})
      qc.invalidateQueries({queryKey: queryKeys.devotions})
      for (const id of applied) {
        qc.invalidateQueries({queryKey: queryKeys.devotion(id)})
        qc.invalidateQueries({queryKey: queryKeys.devotionChainAudit(id)})
      }
      toast.success(
        `Fixed ${applied.length} chain${applied.length === 1 ? '' : 's'}` +
          (stale.length > 0 ? `; ${stale.length} changed since the preview and were left alone` : '') +
          (blocked.length > 0 ? `; ${blocked.length} depend on a fix you unchecked and were left alone` : ''),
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
            <SkippedList skipped={plan.skipped} />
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

/**
 * What the repair leaves for a person. Revisits whose empty chain matches several originals get a button per
 * original; picking one sets the chain and the plan is made again. Revisits waiting on those are counted, not
 * listed, since they clear on their own once the pick is made.
 */
function SkippedList({skipped}: {skipped: ChainRepairPlan['skipped']}) {
  const qc = useQueryClient()
  const pick = useMutation({
    mutationFn: ({id, original}: {id: number; original: number}) => insertIntoChain(id, [original]),
    onSuccess: (_data, {id, original}) => {
      qc.invalidateQueries({queryKey: queryKeys.devotionAudit})
      qc.invalidateQueries({queryKey: queryKeys.devotion(id)})
      qc.invalidateQueries({queryKey: queryKeys.devotionChainAudit(id)})
      toast.success(`Chain set to #${pad3(original)}`)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to set the chain'),
  })

  const picks = skipped.filter((s) => s.choices && s.choices.length > 0)
  const pickNumbers = new Set(picks.map((s) => s.number))
  // Waiting on a pick: counted under the picks, since it clears once that's made. Otherwise listed.
  const waiting = skipped.filter((s) => s.waitingOn != null && pickNumbers.has(s.waitingOn))
  const others = skipped.filter((s) => !s.choices?.length && !waiting.includes(s))
  if (skipped.length === 0) return null

  return (
    <div className="space-y-3">
      {picks.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Pick the original ({picks.length})</p>
          <p className="text-xs text-muted-foreground">
            These revisits have an empty chain and their verses match more than one original.
            {waiting.length > 0 &&
              ` ${waiting.length} later revisit${waiting.length === 1 ? '' : 's'} match${waiting.length === 1 ? 'es' : ''} them too and will be fixed once these are set.`}
          </p>
          <ul className="divide-y rounded-md border">
            {picks.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                <Link
                  to="/devotions/$id"
                  params={{id: String(s.id)}}
                  className="font-medium text-primary hover:underline"
                >
                  #{pad3(s.number)}
                </Link>
                <span className="text-muted-foreground">revisits</span>
                {s.choices!.map((n) => (
                  <Button
                    key={n}
                    size="sm"
                    variant="outline"
                    disabled={pick.isPending}
                    onClick={() => pick.mutate({id: s.id, original: n})}
                  >
                    #{pad3(n)}
                  </Button>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
      {others.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Left for you ({others.length})</p>
          <ul className="space-y-1 text-sm text-muted-foreground">
            {others.map((s) => (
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
  )
}
