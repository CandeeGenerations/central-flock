import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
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

const column = dataTableColumns<HymnSearchListItem>()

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

  const columns = column.columns([
    column.display({
      id: 'title',
      header: 'Title',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => row.original.title,
    }),
    column.display({
      id: 'theme',
      header: 'Theme',
      meta: {cellClassName: 'text-sm text-muted-foreground max-w-[20rem] truncate'},
      cell: ({row}) => row.original.theme,
    }),
    column.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'text-sm text-muted-foreground'},
      cell: ({row}) => fmtDate(row.original.createdAt),
    }),
    column.display({
      id: 'hymnal',
      header: 'Hymnal',
      cell: ({row}) => (
        <Badge variant="outline" className="text-xs">
          {filterLabel(row.original.hymnalFilter)}
        </Badge>
      ),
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
        <DataTable
          data={data?.searches ?? []}
          columns={columns}
          getRowId={(s) => String(s.id)}
          paging={{page, onPageChange: setPage, pageSize: 20, total: data?.total ?? 0, noun: 'searches'}}
          onRowClick={(s) => navigate({to: '/music/hymns/searches/$id', params: {id: String(s.id)}})}
          emptyMessage="No hymn suggestions yet."
          containerClassName="overflow-x-auto border-t"
          footerClassName="px-4"
        />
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
