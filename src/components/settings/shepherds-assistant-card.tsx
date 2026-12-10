import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {type BotSummary, switchOffBot} from '@/lib/api'
import {settingsQueries} from '@/lib/queries/settings'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

// Settings → the Shepherd's Assistant: the Bots signed in to Central Flock through MCP
// (plans/central-flock-mcp.md). Each shows the Areas it was approved for and when it was last used,
// and can be switched off; its tokens stop working at once. A Bot adds itself by signing in from its
// own app, which brings you to the consent page.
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>The Shepherd&rsquo;s Assistant</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Outside AI assistants signed in to Central Flock, such as the Grok devotion bot. They can only read what you
          approved, and never send texts or messages. Connect one from its own app with{' '}
          <code className="rounded bg-muted px-1">
            {typeof window === 'undefined' ? '' : window.location.origin}/mcp
          </code>
          .
        </p>
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {bots?.length === 0 && <p className="text-sm text-muted-foreground">No assistants have signed in yet.</p>}
        {bots?.map((bot) => (
          <BotRow
            key={bot.id}
            bot={bot}
            busy={switchOff.isPending && switchOff.variables === bot.id}
            onSwitchOff={() => switchOff.mutate(bot.id)}
          />
        ))}
      </CardContent>
    </Card>
  )
}

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString() : 'never'
}

function BotRow({bot, busy, onSwitchOff}: {bot: BotSummary; busy: boolean; onSwitchOff: () => void}) {
  const on = !bot.switchedOffAt
  return (
    <div className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{bot.name}</span>
          <Badge variant={on ? 'default' : 'secondary'}>{on ? 'On' : 'Switched off'}</Badge>
        </div>
        <div className="flex flex-wrap gap-1">
          {bot.areas.map((area) => (
            <Badge key={area.id} variant="outline" title={area.description}>
              {area.label}: {area.description.toLowerCase()}
            </Badge>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Approved {when(bot.approvedAt)} · last used {when(bot.lastUsedAt)}
          {bot.switchedOffAt && ` · switched off ${when(bot.switchedOffAt)}`}
        </p>
      </div>
      {on && (
        <Button variant="outline" size="sm" className="shrink-0" onClick={onSwitchOff} disabled={busy}>
          Switch off
        </Button>
      )}
    </div>
  )
}
