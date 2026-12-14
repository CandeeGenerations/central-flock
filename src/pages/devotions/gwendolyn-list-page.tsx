import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {type PageSize, resolvePageSize} from '@/components/ui/pagination'
import {SearchInput} from '@/components/ui/search-input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {formatDate} from '@/lib/date'
import {
  type GwendolynDevotional,
  type GwendolynStatus,
  buildCopyContent,
  buildCopyTitle,
  deleteGwendolynDevotional,
} from '@/lib/gwendolyn-devotion-api'
import {gwendolynDevotionsQueries} from '@/lib/queries/gwendolyn-devotions'
import {queryKeys} from '@/lib/query-keys'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {keepPreviousData, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, useNavigate} from '@tanstack/react-router'
import {EllipsisVertical, Plus, Trash2} from 'lucide-react'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

const PAGE_SIZES: PageSize[] = [10, 25, 50, 'all']

const STATUS_STYLES: Record<GwendolynStatus, {className: string; label: string}> = {
  received: {className: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200', label: 'Received'},
  producing: {className: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200', label: 'Producing'},
  waiting_for_approval: {
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
    label: 'Waiting for Approval',
  },
  ready_to_upload: {
    className: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
    label: 'Ready to Upload',
  },
  done: {className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200', label: 'Done'},
}

function StatusBadge({status}: {status: GwendolynStatus}) {
  const style = STATUS_STYLES[status]
  return (
    <Badge variant="outline" className={style.className}>
      {style.label}
    </Badge>
  )
}

function CopyMenu({devotional}: {devotional: GwendolynDevotional}) {
  const copy = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`))
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label="Copy" onClick={(e) => e.stopPropagation()}>
          <EllipsisVertical className="h-4 w-4 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuLabel>Copy</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => copy(buildCopyTitle(devotional), 'Title')}>Copy title</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => copy(buildCopyContent(devotional), 'Full post')}>
          Copy full + hashtags
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const column = dataTableColumns<GwendolynDevotional>()

function devotionalColumns(onDelete: (devotional: GwendolynDevotional) => void) {
  return column.columns([
    column.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'text-sm'},
      cell: ({row}) => formatDate(row.original.date),
    }),
    column.display({
      id: 'title',
      header: 'Title',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const d = row.original
        return (
          <>
            {d.title}
            {!!d.openFindings && (
              <Badge
                variant="outline"
                className="ml-2 bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                title={`${d.openFindings} open scripture ${d.openFindings === 1 ? 'finding' : 'findings'}`}
              >
                ⚠️ {d.openFindings}
              </Badge>
            )}
          </>
        )
      },
    }),
    column.display({id: 'status', header: 'Status', cell: ({row}) => <StatusBadge status={row.original.status} />}),
    column.display({
      id: 'created',
      header: 'Created',
      meta: {cellClassName: 'text-sm text-muted-foreground'},
      cell: ({row}) => formatDate(row.original.createdAt),
    }),
    column.display({
      id: 'actions',
      header: '',
      meta: {headerClassName: 'w-16', stopRowClick: true},
      cell: ({row}) => (
        <div className="flex items-center gap-1">
          <CopyMenu devotional={row.original} />
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Delete"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onDelete(row.original)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    }),
  ])
}

export function GwendolynListPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [search, setSearch] = usePersistedState('gwend-list-search', '')
  const [statusFilter, setStatusFilter] = usePersistedState('gwend-list-status', 'all')
  const [page, setPage] = usePersistedState('gwend-list-page', 1)
  const [size, setSize] = usePersistedState<PageSize>('gwend-list-size', 25)
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const [debouncedSearch] = useDebouncedValue(search, {wait: 300})

  const {data, isLoading} = useQuery({
    ...gwendolynDevotionsQueries.list({search: debouncedSearch, status: statusFilter, page, size}),
    // Keep the current page on screen while the next one loads
    placeholderData: keepPreviousData,
  })

  const deleteMutation = useMutation({
    mutationFn: deleteGwendolynDevotional,
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.gwendolynDevotions()})
      toast.success('Deleted')
      setDeleteId(null)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  })

  const devotionals = data?.data ?? []
  const total = data?.total ?? 0
  const pageSize = resolvePageSize(size, total)

  // A delete or a bigger page size can leave the remembered page past the end
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  useEffect(() => {
    if (data && page > lastPage) setPage(lastPage)
  }, [data, page, lastPage, setPage])

  const columns = devotionalColumns((d) => setDeleteId(d.id))

  return (
    <div className="p-4 md:p-6 max-w-6xl space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Gwendolyn's</h1>
        <Button asChild size="sm">
          <Link to="/devotions/gwendolyn/new">
            <Plus className="h-4 w-4 mr-1" />
            New
          </Link>
        </Button>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : (
        <>
          <Card size="sm">
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-3">
                <SearchInput
                  value={search}
                  onChange={(v) => {
                    setSearch(v)
                    setPage(1)
                  }}
                  placeholder="Search title…"
                  containerClassName="sm:max-w-sm"
                />
                <Select
                  value={statusFilter}
                  onValueChange={(v) => {
                    setStatusFilter(v)
                    setPage(1)
                  }}
                >
                  <SelectTrigger className="w-full sm:w-52">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="received">Received</SelectItem>
                    <SelectItem value="producing">Producing</SelectItem>
                    <SelectItem value="waiting_for_approval">Waiting for Approval</SelectItem>
                    <SelectItem value="ready_to_upload">Ready to Upload</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
            <DataTable
              data={devotionals}
              columns={columns}
              getRowId={(d) => String(d.id)}
              paging={{
                page,
                onPageChange: setPage,
                pageSize: size,
                total,
                noun: 'devotionals',
                sizeOptions: PAGE_SIZES,
                onPageSizeChange: (s) => {
                  setSize(s)
                  setPage(1)
                },
              }}
              onRowClick={(d) => navigate({to: '/devotions/gwendolyn/$id', params: {id: String(d.id)}})}
              emptyMessage="No devotionals found"
              containerClassName="overflow-x-auto border-t"
            />
          </Card>
        </>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Delete devotional?"
        description="This action cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => deleteId !== null && deleteMutation.mutate(deleteId)}
        loading={deleteMutation.isPending}
      />
    </div>
  )
}
