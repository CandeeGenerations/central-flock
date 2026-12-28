import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {DateTimePicker} from '@/components/ui/date-time-picker'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {RadioGroup, RadioGroupItem} from '@/components/ui/radio-group'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {InlineSpinner} from '@/components/ui/spinner'
import {Textarea} from '@/components/ui/textarea'
import {type CampaignWeek, sendNonReporterReminder} from '@/lib/fill-america-api'
import {weekLabel} from '@/lib/fill-america-core'
import {fillAmericaQueries} from '@/lib/queries/fill-america'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {useState} from 'react'
import {toast} from 'sonner'

function reminderMessage(weekDate: string): string {
  return `Hi {{firstName}}, a quick reminder to send in your Fill America tracts for ${weekLabel(weekDate)}. Thank you!`
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The last week that has started (its Saturday is today or earlier), else the first. */
export function defaultReminderWeek(weeks: Pick<CampaignWeek, 'weekNo' | 'weekDate'>[], today = new Date()): number {
  const iso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  const started = weeks.filter((w) => w.weekDate <= iso)
  return (started.at(-1) ?? weeks[0])?.weekNo ?? 1
}

/**
 * Texts the contacts of every household with a blank cell for one week, now or at a set time. A
 * scheduled text re-checks when it goes out and skips anyone whose household has reported by then.
 * Mount only while open: the week and message are seeded at mount.
 */
export function TextNonReportersDialog({
  campaignId,
  weeks,
  onClose,
}: {
  campaignId: number
  weeks: CampaignWeek[]
  onClose: () => void
}) {
  const qc = useQueryClient()
  const [weekNo, setWeekNo] = useState(() => defaultReminderWeek(weeks))
  const [edited, setEdited] = useState<string | null>(null)
  const [excluded, setExcluded] = useState<Set<number>>(new Set())
  const [when, setWhen] = useState<'now' | 'schedule'>('now')
  const [scheduledAt, setScheduledAt] = useState('')

  const week = weeks.find((w) => w.weekNo === weekNo) ?? weeks[0]
  const {data, isLoading} = useQuery(fillAmericaQueries.nonReporters(campaignId, weekNo))
  const households = data?.households ?? []

  // The week in the text follows the picked week until the text is edited by hand.
  const message = edited ?? (week ? reminderMessage(week.weekDate) : '')

  const textable = (c: (typeof households)[number]['contacts'][number]) => c.status === 'active'
  const recipients = new Set(
    households.flatMap((h) =>
      h.contacts.filter((c) => textable(c) && !excluded.has(c.personId)).map((c) => c.personId),
    ),
  )
  const unlinked = households.filter((h) => h.contacts.length === 0)

  // oxlint-disable-next-line react/purity
  const scheduleInPast = when === 'schedule' && !!scheduledAt && new Date(scheduledAt).getTime() <= Date.now()
  const scheduleMissing = when === 'schedule' && !scheduledAt

  const send = useMutation({
    mutationFn: () =>
      sendNonReporterReminder(campaignId, {
        weekNo,
        content: message,
        excludeIds: [...excluded],
        scheduledAt: when === 'schedule' ? new Date(scheduledAt).toISOString() : undefined,
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({queryKey: queryKeys.messages()})
      toast.success(r.scheduled ? 'Reminder scheduled' : 'Reminder sending')
      onClose()
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Send failed'),
  })

  const toggle = (personId: number, on: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (on) next.delete(personId)
      else next.add(personId)
      return next
    })

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Text Non-Reporters</DialogTitle>
          <DialogDescription>
            Remind the households that haven&rsquo;t turned in their tracts for a week. A blank cell counts as not
            reported; a 0 counts as reported.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fa-reminder-week">Week</Label>
            <Select
              value={String(weekNo)}
              onValueChange={(v) => {
                setWeekNo(Number(v))
                setExcluded(new Set())
              }}
            >
              <SelectTrigger id="fa-reminder-week" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {weeks.map((w) => (
                  <SelectItem key={w.weekNo} value={String(w.weekNo)}>
                    Week {w.weekNo} &middot; {weekLabel(w.weekDate)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Who gets it</Label>
            {isLoading ? (
              <InlineSpinner />
            ) : households.length === 0 ? (
              <p className="text-muted-foreground text-sm">Every household has reported for this week.</p>
            ) : (
              <ul className="max-h-60 divide-y overflow-y-auto rounded-2xl border">
                {households.map((h) => (
                  <li key={h.householdId} className="px-3 py-2 text-sm">
                    <div className="font-medium">{h.householdName}</div>
                    {h.contacts.length === 0 ? (
                      <div className="text-muted-foreground text-xs">No contacts linked</div>
                    ) : (
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        {h.contacts.map((c) => (
                          <label key={c.personId} className="flex items-center gap-2">
                            <Checkbox
                              checked={textable(c) && !excluded.has(c.personId)}
                              disabled={!textable(c)}
                              onCheckedChange={(v) => toggle(c.personId, v === true)}
                            />
                            <span className={textable(c) ? '' : 'text-muted-foreground line-through'}>{c.name}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {unlinked.length > 0 && (
              <p className="text-muted-foreground text-xs">
                {unlinked.length === 1 ? '1 household has' : `${unlinked.length} households have`} no contacts and
                won&rsquo;t be texted. Link them on{' '}
                <Link to="/attendance/settings/households" className="underline">
                  Households
                </Link>
                .
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="fa-reminder-message">Message</Label>
            <Textarea id="fa-reminder-message" value={message} onChange={(e) => setEdited(e.target.value)} rows={4} />
            <p className="text-muted-foreground text-xs">
              {'{{firstName}}'}, {'{{lastName}}'} and {'{{fullName}}'} fill in per person.
            </p>
          </div>

          <div className="space-y-2">
            <Label>When</Label>
            <RadioGroup value={when} onValueChange={(v) => setWhen(v as 'now' | 'schedule')} className="flex gap-6">
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="now" />
                Send now
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="schedule" />
                Schedule
              </label>
            </RadioGroup>
            {when === 'schedule' && (
              <div className="space-y-1">
                <DateTimePicker value={scheduledAt} onChange={setScheduledAt} />
                {scheduleInPast ? (
                  <p className="text-destructive text-xs">Scheduled time must be in the future</p>
                ) : (
                  <p className="text-muted-foreground text-xs">
                    Anyone whose household reports before then is skipped.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={send.isPending}>
            Cancel
          </Button>
          <Button
            onClick={() => send.mutate()}
            disabled={send.isPending || recipients.size === 0 || !message.trim() || scheduleInPast || scheduleMissing}
          >
            {send.isPending
              ? 'Saving...'
              : `${when === 'schedule' ? 'Schedule' : 'Send'} to ${recipients.size} ${recipients.size === 1 ? 'person' : 'people'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
