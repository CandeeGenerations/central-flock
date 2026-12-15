import {PageHeader} from '@/components/page-header'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {SearchInput} from '@/components/ui/search-input'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {PageSpinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {SERVER_PAGE_SIZE_OPTIONS, useTablePaging} from '@/hooks/use-table-paging'
import {quotesQueries} from '@/lib/queries/quotes'
import type {Quote} from '@/lib/quotes-api'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useQuery} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {Plus, X} from 'lucide-react'
import {useState} from 'react'

import {QuoteFormDialog} from './quote-form-dialog'

const routeApi = getRouteApi('/_app/sermons/quotes/')

const column = dataTableColumns<Quote>()

const quoteColumns = column.columns([
  column.display({
    id: 'summary',
    header: 'Summary',
    meta: {cellClassName: 'max-w-xs text-sm'},
    cell: ({row}) => (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="truncate cursor-default">{row.original.summary.slice(0, 120)}</div>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="start" className="max-w-sm">
          {row.original.summary}
        </TooltipContent>
      </Tooltip>
    ),
  }),
  column.display({
    id: 'author',
    header: 'Author',
    meta: {cellClassName: 'text-sm'},
    cell: ({row}) => row.original.author,
  }),
  column.accessor('capturedAt', {
    header: 'Quote Date',
    sortDescFirst: true,
    meta: {headerClassName: 'whitespace-nowrap', cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
    cell: ({row}) => row.original.dateDisplay,
  }),
  column.accessor('createdAt', {
    header: 'Date Added',
    sortDescFirst: true,
    meta: {headerClassName: 'whitespace-nowrap', cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
    cell: ({getValue}) => {
      const createdAt = getValue()
      return createdAt
        ? new Date(createdAt).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })
        : '—'
    },
  }),
  column.display({
    id: 'tags',
    header: 'Tags',
    cell: ({row}) => {
      const tags = row.original.tags
      if (tags.length === 0) return null
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="flex flex-wrap gap-1 cursor-default">
              {tags.slice(0, 2).map((tag) => (
                <Badge key={tag} variant="secondary" className="text-xs">
                  {tag}
                </Badge>
              ))}
              {tags.length > 2 && (
                <Badge variant="outline" className="text-xs">
                  +{tags.length - 2}
                </Badge>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent>{tags.join(', ')}</TooltipContent>
        </Tooltip>
      )
    },
  }),
])

export function QuotesPage() {
  const navigate = useNavigate({from: '/sermons/quotes/'})

  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [authorFilter, setAuthorFilter] = useState('')
  const {page, setPage, pageSize, paging} = useTablePaging('quotes', 20, SERVER_PAGE_SIZE_OPTIONS)
  const [sortField, setSortField] = usePersistedState<'capturedAt' | 'createdAt'>('quotes.sort', 'capturedAt')
  const [sortDir, setSortDir] = usePersistedState<'asc' | 'desc'>('quotes.dir', 'desc')

  const tableSort: TableSort = {id: sortField, desc: sortDir === 'desc'}
  const onSortChange = (next: TableSort) => {
    if (!next) return
    setSortField(next.id as 'capturedAt' | 'createdAt')
    setSortDir(next.desc ? 'desc' : 'asc')
    setPage(1)
  }

  const [addOpenManual, setAddOpenManual] = useState(false)
  // The command palette lands here with ?new=1; derived so the dialog opens on the first render.
  const wantsNew = routeApi.useSearch().new === 1
  const addOpen = addOpenManual || wantsNew
  const setAddOpen = (next: boolean) => {
    setAddOpenManual(next)
    if (!next && wantsNew) navigate({search: (prev) => ({...prev, new: undefined}), replace: true})
  }

  const hasFilters = !!debouncedSearch || !!authorFilter

  const {data, isLoading} = useQuery(
    quotesQueries.list({
      q: debouncedSearch || undefined,
      author: authorFilter || undefined,
      page,
      pageSize,
      sort: sortField,
      dir: sortDir,
    }),
  )

  const {data: authors} = useQuery(quotesQueries.authors())

  const clearFilters = () => {
    setSearch('')
    setAuthorFilter('')
    setPage(1)
  }

  if (isLoading && !data) return <PageSpinner />

  return (
    <TooltipProvider>
      <div className="p-4 md:p-6 space-y-4">
        <PageHeader
          title={
            <>
              Quotes
              {data ? <span className="ml-2 text-base font-normal text-muted-foreground">({data.total})</span> : null}
            </>
          }
          primary={{label: 'Add Quote', icon: Plus, onClick: () => setAddOpen(true)}}
        />
        <Card size="sm">
          <CardContent>
            <div className="flex flex-wrap gap-2 items-center">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search quotes…"
                containerClassName="w-56"
                onClear={() => setSearch('')}
              />
              <SearchableSelect
                value={authorFilter}
                onValueChange={(v) => {
                  setAuthorFilter(v)
                  setPage(1)
                }}
                options={[{value: '', label: 'All authors'}, ...(authors ?? []).map((a) => ({value: a, label: a}))]}
                placeholder="All authors"
                className="w-48"
              />
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="h-3.5 w-3.5 mr-1" /> Clear filters
                </Button>
              )}
            </div>
          </CardContent>
          <DataTable
            data={data?.quotes ?? []}
            columns={quoteColumns}
            getRowId={(q) => String(q.id)}
            sort={tableSort}
            onSortChange={onSortChange}
            manualSorting
            paging={{...paging, total: data?.total ?? 0, noun: 'quotes'}}
            onRowClick={(q) => navigate({to: '/sermons/quotes/$id', params: {id: String(q.id)}})}
            emptyMessage={
              hasFilters ? (
                <>
                  No quotes match.{' '}
                  <Button
                    variant="link"
                    size="inline"
                    type="button"
                    onClick={clearFilters}
                    className="underline text-inherit"
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  No quotes yet.{' '}
                  <Button
                    variant="link"
                    size="inline"
                    type="button"
                    onClick={() => setAddOpen(true)}
                    className="underline text-inherit"
                  >
                    Add one
                  </Button>
                </>
              )
            }
            containerClassName="overflow-x-auto border-t"
          />
        </Card>

        <QuoteFormDialog open={addOpen} onOpenChange={setAddOpen} />
      </div>
    </TooltipProvider>
  )
}
