// A right-hand slide-over that lists a newest-first, paged list and loads the next page as you scroll
// to the bottom (or press Load more). Shared by every History slide-over and a Bot's activity list
// (plans/central-flock-mcp.md decisions 29 and 30), so none of them renders its whole list at once.
import {Button} from '@/components/ui/button'
import {Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle} from '@/components/ui/sheet'
import {InlineSpinner, Spinner} from '@/components/ui/spinner'
import type {Paged} from '@/lib/api'
import type {InfiniteData, UseInfiniteQueryResult} from '@tanstack/react-query'
import {type ReactNode, useEffect, useRef} from 'react'

export function formatWhen(createdAt: string): string {
  return new Date(createdAt.replace(' ', 'T') + 'Z').toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function PagedSheet<T extends {id: number | string}, P extends Paged<T>>({
  open,
  onOpenChange,
  title,
  description,
  query,
  emptyText,
  renderEntry,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: ReactNode
  query: UseInfiniteQueryResult<InfiniteData<P, unknown>>
  emptyText: string
  renderEntry: (entry: T) => ReactNode
}) {
  const entries = query.data?.pages.flatMap((page) => page.entries) ?? []
  const {hasNextPage, isFetchingNextPage, fetchNextPage} = query
  const sentinel = useRef<HTMLDivElement>(null)

  // Load the next page once the bottom of the list scrolls into view.
  useEffect(() => {
    const el = sentinel.current
    if (!open || !el || !hasNextPage) return
    const observer = new IntersectionObserver((seen) => {
      if (seen.some((s) => s.isIntersecting) && !isFetchingNextPage) void fetchNextPage()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [open, hasNextPage, isFetchingNextPage, fetchNextPage, entries.length])

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:!max-w-md">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-auto px-4 pb-4 space-y-1.5">
          {query.isLoading ? (
            <InlineSpinner className="p-0 text-sm" />
          ) : query.isError ? (
            <p className="text-sm text-destructive">{query.error.message}</p>
          ) : entries.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">{emptyText}</p>
          ) : (
            entries.map((entry) => <div key={entry.id}>{renderEntry(entry)}</div>)
          )}
          {hasNextPage && (
            <div ref={sentinel} className="flex justify-center pt-2">
              <Button variant="ghost" size="sm" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                {isFetchingNextPage ? (
                  <>
                    <Spinner size="sm" className="mr-1.5" />
                    Loading…
                  </>
                ) : (
                  'Load more'
                )}
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
