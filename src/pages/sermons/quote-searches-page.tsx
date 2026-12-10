import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Pagination} from '@/components/ui/pagination'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {quotesQueries} from '@/lib/queries/quotes'
import {queryKeys} from '@/lib/query-keys'
import {type QuoteSearch, deleteSearch} from '@/lib/quotes-api'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from '@tanstack/react-router'
import {Plus, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})
}

export function QuoteSearchesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = usePersistedState('qsearches.q', '')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = usePersistedState('qsearches.page', 1)
  const [pendingDelete, setPendingDelete] = useState<QuoteSearch | null>(null)

  const {data, isLoading} = useQuery(quotesQueries.searches({q: debouncedSearch || undefined, page, pageSize: 20}))

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteSearch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.quoteSearches})
      toast.success('Search deleted')
      setPendingDelete(null)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  })

  if (isLoading && !data) return <PageSpinner />

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">
          Quote Searches
          {data ? <span className="ml-2 text-base font-normal text-muted-foreground">({data.total})</span> : null}
        </h2>
        <Button onClick={() => navigate({to: '/sermons/research'})}>
          <Plus className="h-4 w-4 mr-1" /> New Quote Research
        </Button>
      </div>
      <Card size="sm">
        <CardContent>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Filter by topic…"
            containerClassName="w-56"
            onClear={() => setSearch('')}
          />
        </CardContent>
        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Topic</TableHead>
                <TableHead>Sources</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Results</TableHead>
                <TableHead>Model</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.searches.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-12">
                    No searches yet.
                  </TableCell>
                </TableRow>
              ) : (
                (data?.searches ?? []).map((s) => (
                  <TableRow
                    key={s.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => navigate({to: '/sermons/searches/$id', params: {id: String(s.id)}})}
                  >
                    <TableCell className="font-medium">{s.topic}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {s.hasQuotes && (
                          <Badge variant="secondary" className="text-xs">
                            Quotes
                          </Badge>
                        )}
                        {s.hasMusic && (
                          <Badge variant="secondary" className="text-xs">
                            Lyrics
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{fmtDate(s.createdAt)}</TableCell>
                    <TableCell className="text-sm">{s.resultCount}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{s.model}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation()
                          setPendingDelete(s)
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {data && data.total > 20 && (
          <CardContent>
            <Pagination page={page} pageSize={20} total={data.total} onPageChange={setPage} noun="searches" />
          </CardContent>
        )}
      </Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete search?"
        description={
          pendingDelete ? `This will permanently remove the saved search for "${pendingDelete.topic}".` : undefined
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete.id)}
      />
    </div>
  )
}
