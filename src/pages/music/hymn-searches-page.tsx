import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Pagination} from '@/components/ui/pagination'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {type HymnSearchListItem, deleteHymnSearch} from '@/lib/hymns-api'
import {hymnsQueries} from '@/lib/queries/hymns'
import {queryKeys} from '@/lib/query-keys'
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

function filterLabel(filter: HymnSearchListItem['hymnalFilter']): string {
  if (filter === 'both') return 'Both'
  if (filter === 'burgundy') return 'Burgundy'
  return 'Silver'
}

export function HymnSearchesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = usePersistedState('hymns.searches.q', '')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = usePersistedState('hymns.searches.page', 1)
  const [pendingDelete, setPendingDelete] = useState<HymnSearchListItem | null>(null)

  const {data, isLoading} = useQuery(hymnsQueries.searches({q: debouncedSearch || undefined, page, pageSize: 20}))

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteHymnSearch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.hymnSearches})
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
          Song Services
          {data ? <span className="ml-2 text-base font-normal text-muted-foreground">({data.total})</span> : null}
        </h2>
        <Button onClick={() => navigate({to: '/music/hymns'})}>
          <Plus className="h-4 w-4 mr-1" /> New Song Service
        </Button>
      </div>
      <Card size="sm">
        <CardContent>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Filter by title or theme…"
            containerClassName="w-64"
            onClear={() => setSearch('')}
          />
        </CardContent>
        <div className="overflow-x-auto border-t">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Theme</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Hymnal</TableHead>
                <TableHead>Model</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.searches.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-12">
                    No hymn suggestions yet.
                  </TableCell>
                </TableRow>
              ) : (
                (data?.searches ?? []).map((s) => (
                  <TableRow
                    key={s.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => navigate({to: '/music/hymns/searches/$id', params: {id: String(s.id)}})}
                  >
                    <TableCell className="font-medium">{s.title}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[20rem] truncate">{s.theme}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{fmtDate(s.createdAt)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {filterLabel(s.hymnalFilter)}
                      </Badge>
                    </TableCell>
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
        {data && data.total > 0 && (
          <CardContent>
            <Pagination page={page} pageSize={20} total={data.total} onPageChange={setPage} noun="searches" />
          </CardContent>
        )}
      </Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete suggestion?"
        description={
          pendingDelete ? `This will permanently remove the saved suggestion for "${pendingDelete.title}".` : undefined
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete.id)}
      />
    </div>
  )
}
