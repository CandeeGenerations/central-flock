import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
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

const column = dataTableColumns<QuoteSearch>()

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

  const columns = column.columns([
    column.display({
      id: 'topic',
      header: 'Topic',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => row.original.topic,
    }),
    column.display({
      id: 'sources',
      header: 'Sources',
      cell: ({row}) => (
        <div className="flex gap-1">
          {row.original.hasQuotes && (
            <Badge variant="secondary" className="text-xs">
              Quotes
            </Badge>
          )}
          {row.original.hasMusic && (
            <Badge variant="secondary" className="text-xs">
              Lyrics
            </Badge>
          )}
        </div>
      ),
    }),
    column.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'text-sm text-muted-foreground'},
      cell: ({row}) => fmtDate(row.original.createdAt),
    }),
    column.display({
      id: 'results',
      header: 'Results',
      meta: {cellClassName: 'text-sm'},
      cell: ({row}) => row.original.resultCount,
    }),
    column.display({
      id: 'model',
      header: 'Model',
      meta: {cellClassName: 'text-xs text-muted-foreground'},
      cell: ({row}) => row.original.model,
    }),
    column.display({
      id: 'delete',
      header: '',
      meta: {headerClassName: 'w-12', cellClassName: 'text-right', stopRowClick: true},
      cell: ({row}) => (
        <Button variant="ghost" size="icon" onClick={() => setPendingDelete(row.original)}>
          <Trash2 className="h-4 w-4 text-muted-foreground" />
        </Button>
      ),
    }),
  ])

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
        <DataTable
          data={data?.searches ?? []}
          columns={columns}
          getRowId={(s) => String(s.id)}
          paging={{page, onPageChange: setPage, pageSize: 20, total: data?.total ?? 0, noun: 'searches'}}
          onRowClick={(s) => navigate({to: '/sermons/searches/$id', params: {id: String(s.id)}})}
          emptyMessage="No searches yet."
          containerClassName="overflow-x-auto border-t"
          footerClassName="px-4"
        />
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
