import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {deriveFairDays, formatTimeShort, maxShiftRoleFor, slotIndexForSignup} from '@/lib/fair-booth-render'
import {schedulesQueries} from '@/lib/queries/schedules'
import {
  type FairBoothFairRole,
  type FairBoothShiftRole,
  type FairBoothSignup,
  createFairBoothSignup,
  deleteFairBoothSignup,
  fetchFairBoothSchedule,
  moveFairBoothSignup,
  rowFairBoothSignup,
  schedulesKeys,
  updateFairBoothSignup,
} from '@/lib/schedules-api'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {ArrowDown, ArrowLeft, ArrowUp, ChevronLeft, ChevronRight, Plus, Trash2} from 'lucide-react'
import {toast} from 'sonner'

import {FairBoothGrid} from './fair-booth-grid'

const SHIFT_LABEL: Record<FairBoothShiftRole, string> = {
  unit_leader: '— Unit Leader',
  asst_unit: '—— Asst Unit Leader',
  worker: '——— Worker',
}

const TIERS: {role: FairBoothShiftRole; label: string; emptyMsg: string | null}[] = [
  {role: 'unit_leader', label: 'Unit Leader', emptyMsg: 'No Unit Leader assigned'},
  {role: 'asst_unit', label: 'Asst Unit Leader', emptyMsg: 'No Asst Unit Leader assigned'},
  {role: 'worker', label: 'Workers', emptyMsg: null},
]

const routeApi = getRouteApi('/_app/schedules/fair-booth/$id/day/$date')

export function FairBoothDayPage() {
  const {id, date} = routeApi.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const scheduleId = Number(id)

  const {data: detail, isLoading} = useQuery(schedulesQueries.fairBooth(scheduleId))

  const invalidate = () => queryClient.invalidateQueries({queryKey: schedulesKeys.fairBooth(scheduleId)})

  const addMutation = useMutation({
    mutationFn: (body: {
      personId: number
      dayDate: string
      startMinute: number
      endMinute: number
      shiftRole: FairBoothShiftRole
    }) => createFairBoothSignup(scheduleId, body),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
  })
  const updateMutation = useMutation({
    mutationFn: ({signupId, body}: {signupId: number; body: Partial<FairBoothSignup>}) =>
      updateFairBoothSignup(scheduleId, signupId, body),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
  })
  const deleteMutation = useMutation({
    mutationFn: (signupId: number) => deleteFairBoothSignup(scheduleId, signupId),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
  })
  const moveMutation = useMutation({
    mutationFn: ({signupId, direction}: {signupId: number; direction: 'up' | 'down'}) =>
      moveFairBoothSignup(scheduleId, signupId, direction),
    onSuccess: invalidate,
  })
  const rowMutation = useMutation({
    mutationFn: ({signupId, direction}: {signupId: number; direction: 'up' | 'down' | 'reset'}) =>
      rowFairBoothSignup(scheduleId, signupId, direction),
    onSuccess: invalidate,
  })

  if (isLoading || !detail) return <PageSpinner />
  if (!detail.schedule.scopeStart) return <div className="p-4">Schedule missing scope start.</div>
  if (!date) return <div className="p-4">Missing date</div>

  let days: ReturnType<typeof deriveFairDays>
  try {
    days = deriveFairDays(detail.schedule.scopeStart)
  } catch {
    return <div className="text-destructive p-4">Invalid schedule start (not a Friday).</div>
  }
  const dayIdx = days.findIndex((d) => d.date === date)
  if (dayIdx === -1) return <div className="p-4">Date not in this fair</div>
  const day = days[dayIdx]
  const dayDate = new Date(date + 'T12:00:00')
  const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayDate.getDay()]

  const daySignups = detail.signups.filter((s) => s.dayDate === date)
  const rosterIds = new Set(detail.rosterPersonIds)
  const attrsByPerson = new Map(detail.rosterAttrs.map((a) => [a.personId, a]))

  function addToSlot(slotIdx: number) {
    const inSlot = new Set(daySignups.filter((sg) => slotIndexForSignup(sg, day) === slotIdx).map((sg) => sg.personId))
    const pid = detail!.rosterPersonIds.find((p) => !inSlot.has(p))
    if (!pid) {
      toast.error('Every roster member is already in this slot.')
      return
    }
    const slot = day.slots[slotIdx]
    addMutation.mutate({
      personId: pid,
      dayDate: date!,
      startMinute: slot.startMinute,
      endMinute: slot.endMinute,
      shiftRole: 'worker',
    })
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate({to: '/schedules/fair-booth/$id', params: {id: String(scheduleId)}})}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h2 className="text-2xl font-bold">
          {dayName}, {dayDate.toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'})}
        </h2>
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            disabled={dayIdx === 0}
            onClick={() =>
              navigate({
                to: '/schedules/fair-booth/$id/day/$date',
                params: {id: String(scheduleId), date: days[dayIdx - 1].date},
              })
            }
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={dayIdx === days.length - 1}
            onClick={() =>
              navigate({
                to: '/schedules/fair-booth/$id/day/$date',
                params: {id: String(scheduleId), date: days[dayIdx + 1].date},
              })
            }
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="md:sticky md:top-4 md:self-start space-y-3">
          <h3 className="font-medium">Preview</h3>
          <div className="max-h-[calc(100vh-16rem)] overflow-x-auto overflow-y-auto rounded border p-2">
            <FairBoothGrid
              scopeStart={detail.schedule.scopeStart}
              signups={daySignups}
              people={detail.people}
              rosterAttrs={detail.rosterAttrs}
              onlyDate={date}
            />
          </div>
          <Legend />
        </div>

        <div className="space-y-4">
          {day.slots.map((slot, slotIdx) => {
            const slotSignups = daySignups
              .filter((s) => slotIndexForSignup(s, day) === slotIdx)
              .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
            const slotLabel = `${formatTimeShort(slot.startMinute)}–${formatTimeShort(slot.endMinute)} PM`
            return (
              <Card key={slotIdx}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span>
                      {day.slots.length > 1 ? `Slot ${slotIdx + 1} ` : ''}
                      <span className="text-muted-foreground text-sm font-normal">({slotLabel})</span>
                    </span>
                    <Button variant="outline" size="sm" onClick={() => addToSlot(slotIdx)}>
                      <Plus className="mr-1 h-3 w-3" /> Add signup
                    </Button>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {TIERS.map((tier) => {
                    const tierSignups = slotSignups.filter((s) => s.shiftRole === tier.role)
                    return (
                      <div key={tier.role} className="space-y-2">
                        <div className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
                          {tier.label}
                        </div>
                        {tierSignups.length === 0
                          ? tier.emptyMsg && <p className="text-destructive/70 text-xs italic">{tier.emptyMsg}</p>
                          : tierSignups.map((s) => (
                              <SignupCard
                                key={s.id}
                                signup={s}
                                day={day}
                                detail={detail}
                                daySignups={daySignups}
                                rosterIds={rosterIds}
                                attrsByPerson={attrsByPerson}
                                onUpdate={(body) => updateMutation.mutate({signupId: s.id, body})}
                                onDelete={() => deleteMutation.mutate(s.id)}
                                onMove={(direction) => moveMutation.mutate({signupId: s.id, direction})}
                                onRow={(direction) => rowMutation.mutate({signupId: s.id, direction})}
                              />
                            ))}
                      </div>
                    )
                  })}
                  <Button variant="outline" size="sm" onClick={() => addToSlot(slotIdx)}>
                    <Plus className="mr-1 h-3 w-3" /> Add signup
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}

interface SignupCardProps {
  signup: FairBoothSignup
  day: ReturnType<typeof deriveFairDays>[number]
  detail: NonNullable<ReturnType<typeof useQuery<Awaited<ReturnType<typeof fetchFairBoothSchedule>>>>['data']>
  daySignups: FairBoothSignup[]
  rosterIds: Set<number>
  attrsByPerson: Map<number, {fairRole: FairBoothFairRole; nameOverride?: string | null}>
  onUpdate: (body: Partial<FairBoothSignup>) => void
  onDelete: () => void
  onMove: (direction: 'up' | 'down') => void
  onRow: (direction: 'up' | 'down' | 'reset') => void
}

function SignupCard({
  signup: s,
  day,
  detail,
  daySignups,
  rosterIds,
  attrsByPerson,
  onUpdate,
  onDelete,
  onMove,
  onRow,
}: SignupCardProps) {
  const person = detail.people.find((p) => p.id === s.personId)
  const fairRole: FairBoothFairRole = attrsByPerson.get(s.personId)?.fairRole ?? 'worker'
  const maxRole = maxShiftRoleFor(fairRole)
  const allowedShifts: FairBoothShiftRole[] =
    maxRole === 'worker'
      ? ['worker']
      : maxRole === 'asst_unit'
        ? ['worker', 'asst_unit']
        : ['worker', 'asst_unit', 'unit_leader']
  const onRoster = rosterIds.has(s.personId)
  return (
    <div
      className={`space-y-2 rounded p-2 ${
        s.shiftRole === 'unit_leader'
          ? 'border-2 border-purple-400'
          : s.shiftRole === 'asst_unit'
            ? 'border-2 border-blue-400'
            : 'border'
      }`}
    >
      {/* One labelled control per line, sharing a w-14 label gutter. These
          rows deliberately do NOT wrap: cramming Person + Row + the move/delete
          cluster onto one flex-wrap line broke mid-row in the narrow two-column
          layout, stranding a lone arrow on its own line. The selects flex to
          fill instead, and the action cluster stays pinned right of Person. */}
      <div className="flex items-center gap-2">
        <Label className="w-14 shrink-0 text-xs">Person</Label>
        <SearchableSelect
          value={String(s.personId)}
          onValueChange={(v) => onUpdate({personId: Number(v)} as Partial<FairBoothSignup>)}
          options={detail.people
            .filter((p) => {
              if (p.id === s.personId) return true
              const mySlot = slotIndexForSignup(s, day)
              return !daySignups.some(
                (other) => other.id !== s.id && other.personId === p.id && slotIndexForSignup(other, day) === mySlot,
              )
            })
            .map((p) => {
              const override = attrsByPerson.get(p.id)?.nameOverride
              const label =
                override && override.trim() !== ''
                  ? override.trim()
                  : [p.firstName, p.lastName].filter(Boolean).join(' ') || `Person ${p.id}`
              return {value: String(p.id), label}
            })}
          className="w-auto min-w-0 flex-1"
        />
        {/* Reorder within the tier, and delete. Actions, not fields — pinned
            right of the Person select rather than given their own row. */}
        <div className="ml-auto flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onMove('up')}>
            <ArrowUp className="h-3 w-3" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onMove('down')}>
            <ArrowDown className="h-3 w-3" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onDelete}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
      {!onRoster && <p className="pl-16 text-xs text-yellow-700">⚠ no longer on roster</p>}
      <div className="flex items-center gap-2">
        <Label className="w-14 shrink-0 text-xs">Row</Label>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onRow('up')}>
          <ArrowUp className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onRow('down')}>
          <ArrowDown className="h-3 w-3" />
        </Button>
        {s.displayRowOverride !== null && (
          <Button variant="link" size="sm" className="h-7 px-1 text-xs" onClick={() => onRow('reset')}>
            reset
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <Label className="w-14 shrink-0 text-xs">Time</Label>
        <TimePicker value={s.startMinute} onChange={(v) => onUpdate({startMinute: v})} />
        <span className="shrink-0">→</span>
        <TimePicker value={s.endMinute} onChange={(v) => onUpdate({endMinute: v})} />
        {person?.isHispanic && <span className="ml-2 shrink-0 text-xs text-emerald-700">Hispanic</span>}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <Label className="w-14 shrink-0 text-xs">Role</Label>
        {allowedShifts.length === 1 ? (
          <span className="text-muted-foreground bg-muted/30 rounded border px-2 py-1 text-xs">
            {SHIFT_LABEL[s.shiftRole]}
          </span>
        ) : (
          <Select value={s.shiftRole} onValueChange={(v) => onUpdate({shiftRole: v as FairBoothShiftRole})}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {allowedShifts.map((r) => (
                <SelectItem key={r} value={r}>
                  {SHIFT_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  )
}

function Legend() {
  const headcount: {color: string; label: string}[] = [
    {color: 'bg-red-200', label: '≤ 3'},
    {color: 'bg-orange-200', label: '4'},
    {color: 'bg-yellow-200', label: '5'},
    {color: 'bg-cyan-200', label: '6'},
    {color: 'bg-blue-200', label: '7'},
    {color: 'bg-green-200', label: '8'},
    {color: 'bg-purple-200', label: '> 8'},
  ]
  const coverage: {color: string; label: string}[] = [
    {color: 'bg-green-300', label: 'Hispanic full day'},
    {color: 'bg-orange-300', label: 'Hispanic partial'},
    {color: 'bg-red-300', label: 'No Hispanic'},
  ]
  return (
    <div className="rounded border p-2 text-xs space-y-2">
      <div>
        <div className="text-muted-foreground mb-1 text-[10px] font-semibold uppercase tracking-wide">Headcount</div>
        <div className="flex flex-wrap gap-2">
          {headcount.map((h) => (
            <div key={h.label} className="flex items-center gap-1">
              <span className={`inline-block h-3 w-4 rounded border ${h.color}`} />
              <span>{h.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="text-muted-foreground mb-1 text-[10px] font-semibold uppercase tracking-wide">Day header</div>
        <div className="flex flex-wrap gap-2">
          {coverage.map((c) => (
            <div key={c.label} className="flex items-center gap-1">
              <span className={`inline-block h-3 w-4 rounded border ${c.color}`} />
              <span>{c.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="text-muted-foreground mb-1 text-[10px] font-semibold uppercase tracking-wide">Markers</div>
        <div className="flex flex-wrap gap-3">
          <span className="font-mono">— Unit Leader</span>
          <span className="font-mono">—— Asst Unit Leader</span>
          <span className="font-mono">——— Worker</span>
          <span className="font-mono">
            ★ Worker · ★★ Asst Unit · ★★★ Unit Leader · ★★★★ Asst Fair Mgr · ★★★★★ Fair Mgr
          </span>
        </div>
      </div>
    </div>
  )
}

function TimePicker({value, onChange}: {value: number; onChange: (v: number) => void}) {
  // 30-minute options from 2:00 PM to 10:00 PM (unbounded — soft slot reflow).
  const opts: number[] = []
  for (let m = 14 * 60; m <= 22 * 60; m += 30) opts.push(m)
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="h-7 w-24 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opts.map((m) => (
          <SelectItem key={m} value={String(m)}>
            {formatTimeShort(m)} PM
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
