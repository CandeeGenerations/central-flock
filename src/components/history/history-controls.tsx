// Undo / Redo / History for any section with a History (CONTEXT.md → History, Change; docs/adr/0041):
// one linear timeline where Undo reverses the latest Change and Restore to here rolls back everything
// after an older one, itself undoable. The section passes its own History query and actions, so
// Calendar Print, Special Music and anything a Bot can change share one control and one paged
// slide-over (plans/central-flock-mcp.md decision 30).
import {useHotkeyLabel} from '@/components/hotkey-label'
import {Button} from '@/components/ui/button'
import type {HistoryEntry, HistoryPage} from '@/lib/api'
import {useHotkey} from '@tanstack/react-hotkeys'
import {
  type InfiniteData,
  type QueryKey,
  type UseInfiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
} from '@tanstack/react-query'
import {History, Redo2, Undo2} from 'lucide-react'
import {type ReactNode, useState} from 'react'
import {toast} from 'sonner'

import {PagedSheet, formatWhen} from './paged-sheet'

export interface HistoryActions {
  undo: () => Promise<{description: string}>
  redo: () => Promise<{description: string}>
  restore: (id: number) => Promise<{description: string}>
  /** Refresh everything a Change may have touched, this History included. */
  onChanged: () => void
}

export function HistoryControls<K extends QueryKey>({
  query,
  actions,
  title,
  description,
  hotkeyName,
}: {
  /** The section's infiniteQueryOptions factory result, e.g. calendarQueries.printHistory(). */
  query: UseInfiniteQueryOptions<HistoryPage, Error, InfiniteData<HistoryPage>, K, number | undefined>
  actions: HistoryActions
  title: string
  description: ReactNode
  /** What ⌘Z undoes, for the devtools' list of shortcuts: "calendar change". */
  hotkeyName: string
}) {
  const [open, setOpen] = useState(false)

  const historyQuery = useInfiniteQuery(query)
  // Every page carries the undo/redo state and the current Change; the first is the freshest.
  const firstPage = historyQuery.data?.pages[0]
  const canUndo = firstPage?.canUndo ?? false
  const canRedo = firstPage?.canRedo ?? false
  const currentId = firstPage?.currentId ?? null

  const redoMutation = useMutation({
    mutationFn: actions.redo,
    onSuccess: (r) => {
      actions.onChanged()
      toast.success(`Redid “${r.description}”`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const undoMutation = useMutation({
    mutationFn: actions.undo,
    onSuccess: (r) => {
      actions.onChanged()
      toast.success(`Undid “${r.description}”`, {action: {label: 'Redo', onClick: () => redoMutation.mutate()}})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const restoreMutation = useMutation({
    mutationFn: actions.restore,
    onSuccess: (r) => {
      actions.onChanged()
      toast.success(r.description, {action: {label: 'Undo', onClick: () => undoMutation.mutate()}})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const busy = undoMutation.isPending || redoMutation.isPending || restoreMutation.isPending

  // ⌘Z / ⇧⌘Z (Ctrl on other platforms) when not typing in a field or working in a dialog: text fields
  // keep their own undo (ignoreInputs), and an open dialog hands the keys back to the browser.
  const formatHotkey = useHotkeyLabel()
  const noDialogOpen = () => !document.querySelector('[role="dialog"]')
  useHotkey('Mod+Z', () => undoMutation.mutate(), {
    ignoreInputs: true,
    enabled: () => canUndo && !busy && noDialogOpen(),
    meta: {name: `Undo ${hotkeyName}`},
  })
  useHotkey('Mod+Shift+Z', () => redoMutation.mutate(), {
    ignoreInputs: true,
    enabled: () => canRedo && !busy && noDialogOpen(),
    meta: {name: `Redo ${hotkeyName}`},
  })

  return (
    <>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          title={`Undo (${formatHotkey('Mod+Z')})`}
          aria-label="Undo"
          disabled={!canUndo || busy}
          onClick={() => undoMutation.mutate()}
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          title={`Redo (${formatHotkey('Mod+Shift+Z')})`}
          aria-label="Redo"
          disabled={!canRedo || busy}
          onClick={() => redoMutation.mutate()}
        >
          <Redo2 className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <History className="h-4 w-4 mr-1.5" /> History
        </Button>
      </div>

      <PagedSheet<HistoryEntry, HistoryPage>
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        query={historyQuery}
        emptyText="No changes yet."
        renderEntry={(entry) => (
          <HistoryRow
            entry={entry}
            isCurrent={entry.id === currentId}
            disabled={busy}
            onRestore={() => restoreMutation.mutate(entry.id)}
          />
        )}
      />
    </>
  )
}

function HistoryRow({
  entry,
  isCurrent,
  disabled,
  onRestore,
}: {
  entry: HistoryEntry
  isCurrent: boolean
  disabled: boolean
  onRestore: () => void
}) {
  return (
    <div className={`rounded-md border p-2.5 text-sm ${entry.undone ? 'opacity-50' : 'bg-card'}`}>
      <div className={`break-words ${entry.undone ? 'line-through' : ''}`}>{entry.description}</div>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {formatWhen(entry.createdAt)}
          {entry.undone && ' · undone'}
          {isCurrent && ' · current'}
        </span>
        {!entry.undone && !isCurrent && (
          <Button
            variant="link"
            size="inline"
            type="button"
            className="underline hover:text-foreground disabled:opacity-50 text-inherit"
            disabled={disabled}
            onClick={onRestore}
          >
            Restore to here
          </Button>
        )}
      </div>
    </div>
  )
}
