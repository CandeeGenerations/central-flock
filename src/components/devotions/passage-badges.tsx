// Where a pool Passage came from, and any warning the add tool stored on it (plans/central-flock-mcp.md
// decision 11): shown on the Passage Pool and in the scan page's passage picker.
import {Badge} from '@/components/ui/badge'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import type {PassageWarning, PoolPassage} from '@/lib/devotion-api'
import {AlertTriangle, Bot} from 'lucide-react'

const SOURCE_LABELS: Record<PoolPassage['source'], string> = {grok: 'Grok', claude: 'Claude', manual: 'Manual'}

export function PassageSourceBadge({source}: {source: PoolPassage['source']}) {
  return (
    <Badge variant="outline" className="shrink-0 gap-1 font-normal text-muted-foreground">
      {source === 'grok' && <Bot className="h-3 w-3" />}
      {SOURCE_LABELS[source]}
    </Badge>
  )
}

/** One line per warning: what it repeats and why. */
export function warningText(w: PassageWarning): string {
  return `Talking points like ${w.earlier}${w.earlierTitle ? ` “${w.earlierTitle}”` : ''} on ${w.sharedVerses}: ${w.reason}`
}

export function PassageWarningBadge({warnings}: {warnings: PassageWarning[]}) {
  if (!warnings.length) return null
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className="shrink-0 gap-1 border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-400"
          >
            <AlertTriangle className="h-3 w-3" />
            Similar points
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-sm">
          <ul className="text-xs space-y-1">
            {warnings.map((w, i) => (
              <li key={i}>{warningText(w)}</li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
