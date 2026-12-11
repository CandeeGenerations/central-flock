import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {navGroups} from '@/lib/nav-config'
import {usePathName} from '@/lib/page-name'
import {type Pin, removePin, renamePin, reorderPins} from '@/lib/pins-api'
import {pinQueries} from '@/lib/queries/pins'
import {queryKeys} from '@/lib/query-keys'
import {cn} from '@/lib/utils'
import {
  DndContext,
  type DragEndEvent,
  MouseSensor,
  closestCenter,
  useDndMonitor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {SortableContext, arrayMove, rectSortingStrategy, useSortable} from '@dnd-kit/sortable'
import {CSS} from '@dnd-kit/utilities'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, type LinkProps, useRouter} from '@tanstack/react-router'
import {ArrowDown, ArrowUp, Home, MoreHorizontal, Pencil, Pin as PinIcon, PinOff} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'
import {createElement, useRef, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

// Home's Pins (CONTEXT.md → Pin, ADR 0048): pages the Owner chose to keep here, pinned from the top bar or
// Cmd+K. Each tile opens the exact address it was pinned at. Reorder by dragging on a computer, or with
// Move up / Move down in a tile's menu (the phone has no drag: a long press would fight scrolling).

/** The sidebar icon of the most specific nav entry the address sits under, else a pin. */
export function pinIcon(path: string): LucideIcon {
  const pathname = path.split('?')[0]
  let best: {icon: LucideIcon; length: number} | null = null
  for (const group of navGroups) {
    for (const child of group.children) {
      for (const to of [child.to, ...(child.matchPaths ?? [])]) {
        const matches = pathname === to || pathname.startsWith(to + '/')
        if (matches && (!best || to.length > best.length)) best = {icon: child.icon, length: to.length}
      }
    }
  }
  return best?.icon ?? (pathname === '/' ? Home : PinIcon)
}

export function PinsGrid() {
  const qc = useQueryClient()
  const {data: pins} = useQuery(pinQueries.all())
  const [renaming, setRenaming] = useState<Pin | null>(null)

  // Mouse only: a keyboard drag would take Enter from the Pin's link, and Move up/down in each
  // tile's menu already reorders from the keyboard (and on a phone).
  const sensors = useSensors(useSensor(MouseSensor, {activationConstraint: {distance: 6}}))

  // Reorder shows at once and puts the server's order back if the save fails.
  const reorder = useMutation({
    mutationFn: (next: Pin[]) => reorderPins(next.map((p) => p.id)),
    onMutate: (next) => {
      const previous = qc.getQueryData<Pin[]>(queryKeys.pins)
      qc.setQueryData(queryKeys.pins, next)
      return {previous}
    },
    onError: (err: Error, _next, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.pins, ctx.previous)
      toast.error(err.message)
    },
    onSettled: () => qc.invalidateQueries({queryKey: queryKeys.pins}),
  })

  const unpin = useMutation({
    mutationFn: (pin: Pin) => removePin(pin.id),
    onSuccess: () => toast.success('Unpinned from Home'),
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => qc.invalidateQueries({queryKey: queryKeys.pins}),
  })

  if (!pins) return null

  const move = (from: number, to: number) => {
    if (to < 0 || to >= pins.length) return
    reorder.mutate(arrayMove(pins, from, to))
  }

  const onDragEnd = ({active, over}: DragEndEvent) => {
    if (!over || active.id === over.id) return
    move(
      pins.findIndex((p) => p.id === active.id),
      pins.findIndex((p) => p.id === over.id),
    )
  }

  return (
    <section>
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Pinned</h2>
      {pins.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Pin any page with the <PinIcon className="inline h-3.5 w-3.5 align-[-2px]" /> at the top of it, or “Pin this
          page” in search, and it shows up here.
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={pins.map((p) => p.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
              {pins.map((pin, i) => (
                <PinTile
                  key={pin.id}
                  pin={pin}
                  first={i === 0}
                  last={i === pins.length - 1}
                  onMove={(delta) => move(i, i + delta)}
                  onRename={() => setRenaming(pin)}
                  onUnpin={() => unpin.mutate(pin)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
      <RenamePinDialog pin={renaming} onClose={() => setRenaming(null)} />
    </section>
  )
}

function PinTile({
  pin,
  first,
  last,
  onMove,
  onRename,
  onUnpin,
}: {
  pin: Pin
  first: boolean
  last: boolean
  onMove: (delta: -1 | 1) => void
  onRename: () => void
  onUnpin: () => void
}) {
  const router = useRouter()
  const {listeners, setNodeRef, transform, transition, isDragging} = useSortable({id: pin.id})
  // Dropping a dragged tile ends in a click on its link: that click must not open the Pin. The flag
  // outlives the drag by a moment, so the click that follows the drop still sees it.
  const dragged = useRef(false)
  const settle = () => setTimeout(() => (dragged.current = false), 100)
  useDndMonitor({
    onDragStart: ({active}) => {
      if (active.id === pin.id) dragged.current = true
    },
    onDragEnd: settle,
    onDragCancel: settle,
  })
  // The stored address carries its search string; the router parses it the way it parses a URL, so
  // `?add=1` comes back as the number the route's schema expects.
  const [pathname, query] = pin.path.split(/\?(.*)/s)
  const search = query ? router.options.parseSearch(`?${query}`) : undefined
  // A Pin to a page under another (a Nursery Schedule's December 2026) names that page above its label.
  const {crumbs} = usePathName(pathname, search)
  const above = crumbs.at(-2)
  const parent = above?.href && above.label !== pin.label ? above.label : null

  return (
    <div
      ref={setNodeRef}
      style={{transform: CSS.Translate.toString(transform), transition}}
      className={cn(
        'group flex items-center rounded-lg border bg-card transition-colors hover:bg-muted/50',
        isDragging && 'relative z-10 shadow-lg',
      )}
      {...listeners}
    >
      {/* A path from the database is a URL, not a typed route (docs/conventions/routes.md). */}
      <Link
        to={pathname as LinkProps['to']}
        search={search as LinkProps['search']}
        onClickCapture={(e) => {
          if (!dragged.current) return
          e.preventDefault()
          e.stopPropagation()
          dragged.current = false
        }}
        className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 sm:gap-3 sm:px-3 sm:py-2.5"
      >
        <span className="rounded-md bg-primary/10 p-1 sm:p-1.5 shrink-0">
          {createElement(pinIcon(pin.path), {className: 'h-4 w-4 text-primary'})}
        </span>
        <span className="min-w-0">
          {parent && <span className="block truncate text-xs text-muted-foreground">{parent}</span>}
          <span className="line-clamp-2 text-sm font-medium leading-tight sm:block sm:truncate sm:leading-normal">
            {pin.label}
          </span>
        </span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Options for ${pin.label}`}
            className="mr-1 rounded p-1 sm:mr-1.5 sm:p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            // Keep a click on the menu from starting a drag.
            onPointerDown={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onRename}>
            <Pencil className="h-4 w-4 mr-2" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem disabled={first} onSelect={() => onMove(-1)}>
            <ArrowUp className="h-4 w-4 mr-2" />
            Move up
          </DropdownMenuItem>
          <DropdownMenuItem disabled={last} onSelect={() => onMove(1)}>
            <ArrowDown className="h-4 w-4 mr-2" />
            Move down
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onUnpin}>
            <PinOff className="h-4 w-4 mr-2" />
            Unpin
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

const renameSchema = z.object({
  label: z.string().trim().min(1, 'Give the Pin a name').max(80, 'Keep it under 80 characters'),
})

function RenamePinDialog({pin, onClose}: {pin: Pin | null; onClose: () => void}) {
  return (
    <Dialog open={!!pin} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Rename Pin</DialogTitle>
        </DialogHeader>
        {pin && <RenamePinForm pin={pin} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function RenamePinForm({pin, onClose}: {pin: Pin; onClose: () => void}) {
  const qc = useQueryClient()
  const rename = useMutation({
    mutationFn: (label: string) => renamePin(pin.id, label),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.pins})
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })
  const form = useAppForm({
    defaultValues: {label: pin.label},
    validators: {onChange: renameSchema},
    // Errors are toasted by the mutation; swallow the rejection so the form is left as typed.
    onSubmit: ({value}) => rename.mutateAsync(value.label.trim()).catch(() => {}),
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="label">{(field) => <field.TextField label="Name" id="pin-label" autoFocus />}</form.AppField>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton>Save</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
