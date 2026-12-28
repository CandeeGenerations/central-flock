// oxlint-disable-next-line no-restricted-imports -- Confirm Dialog: removing a bot needs a sentence on what happens to its History
import {useConfirm} from '@/components/confirm-dialog'
import {PagedSheet, formatWhen} from '@/components/history/paged-sheet'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {InlineSpinner} from '@/components/ui/spinner'
import {type BotActivityEntry, type BotSummary, type Paged, removeBot, switchOffBot} from '@/lib/api'
import {settingsQueries} from '@/lib/queries/settings'
import {queryKeys} from '@/lib/query-keys'
import {useInfiniteQuery, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, type LinkProps} from '@tanstack/react-router'
import {useState} from 'react'
import {toast} from 'sonner'

// Settings → the Shepherd's Assistant: the Bots signed in to Central Flock through MCP
// (plans/central-flock-mcp.md). Each shows the Areas it was approved for and when it was last used,
// and can be switched off; its tokens stop working at once. A switched-off one can then be removed, with
// its activity list. A Bot adds itself by signing in from its
// own app, which brings you to the consent page. Activity lists every change a Bot made (decision 29).
export function ShepherdsAssistantCard() {
  const queryClient = useQueryClient()
  const {data: bots, isLoading} = useQuery(settingsQueries.bots())

  const switchOff = useMutation({
    mutationFn: switchOffBot,
    onSuccess: () => {
      toast.success('Switched off')
      queryClient.invalidateQueries({queryKey: queryKeys.bots})
    },
    onError: (error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: removeBot,
    onSuccess: () => {
      toast.success('Removed')
      queryClient.invalidateQueries({queryKey: queryKeys.bots})
    },
    onError: (error) => toast.error(error.message),
  })
  const {confirm, dialog: confirmDialog} = useConfirm()
  const confirmRemove = (bot: BotSummary) =>
    confirm({
      title: `Remove ${bot.name}?`,
      description:
        'It disappears from this list along with its activity. Changes it made stay in each History. To use it again, connect it from its app and approve it as new.',
      confirmLabel: 'Remove',
      onConfirm: () => remove.mutate(bot.id),
    })

  return (
    <Card>
      <CardHeader>
        <CardTitle>The Shepherd&rsquo;s Assistant</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Outside AI assistants, such as Claude, ChatGPT or Cursor, signed in to Central Flock. They can only use the
          Areas you approved, and never send texts or messages. Connect one from its own app with{' '}
          <code className="rounded bg-muted px-1 break-all">
            {typeof window === 'undefined' ? '' : window.location.origin}/mcp
          </code>
          .
        </p>
        {isLoading && <InlineSpinner className="p-0 text-sm" />}
        {bots?.length === 0 && <p className="text-sm text-muted-foreground">No assistants have signed in yet.</p>}
        {bots?.map((bot) => (
          <BotRow
            key={bot.id}
            bot={bot}
            busy={
              (switchOff.isPending && switchOff.variables === bot.id) ||
              (remove.isPending && remove.variables === bot.id)
            }
            onSwitchOff={() => switchOff.mutate(bot.id)}
            onRemove={() => confirmRemove(bot)}
          />
        ))}
        {confirmDialog}
      </CardContent>
    </Card>
  )
}

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString() : 'never'
}

function BotRow({
  bot,
  busy,
  onSwitchOff,
  onRemove,
}: {
  bot: BotSummary
  busy: boolean
  onSwitchOff: () => void
  onRemove: () => void
}) {
  const on = !bot.switchedOffAt
  const [activityOpen, setActivityOpen] = useState(false)
  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-medium break-words">{bot.name}</span>
          <Badge variant={on ? 'default' : 'secondary'}>{on ? 'On' : 'Switched off'}</Badge>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setActivityOpen(true)}>
            Activity
          </Button>
          {on ? (
            <Button variant="outline" size="sm" onClick={onSwitchOff} disabled={busy}>
              Switch off
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={onRemove} disabled={busy}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {activityOpen && <BotActivitySheet bot={bot} onClose={() => setActivityOpen(false)} />}
      {bot.areas.length > 0 && (
        <ul className="space-y-1.5">
          {bot.areas.map((area) => (
            <li key={area.id} className="flex flex-col gap-x-2 text-sm sm:flex-row">
              <span className="shrink-0 font-medium sm:w-36">{area.label}</span>
              <span className="text-muted-foreground">{area.description}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Approved {when(bot.approvedAt)} · last used {when(bot.lastUsedAt)}
        {bot.switchedOffAt && ` · switched off ${when(bot.switchedOffAt)}`}
      </p>
    </div>
  )
}

// Mounted only while open, so a Bot's activity is read when you look at it.
function BotActivitySheet({bot, onClose}: {bot: BotSummary; onClose: () => void}) {
  const query = useInfiniteQuery(settingsQueries.botActivity(bot.id))
  return (
    <PagedSheet<BotActivityEntry, Paged<BotActivityEntry>>
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${bot.name} activity`}
      description="Every change this assistant made, newest first. What it only read isn't listed."
      query={query}
      emptyText="No changes yet."
      renderEntry={(entry) => (
        <div className="rounded-md border bg-card p-2.5 text-sm">
          <div className="break-words">{entry.description}</div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{formatWhen(entry.createdAt)}</span>
            {entry.link && (
              <Link to={entry.link as LinkProps['to']} className="underline hover:text-foreground" onClick={onClose}>
                Open
              </Link>
            )}
          </div>
        </div>
      )}
    />
  )
}
