import {Badge} from '@/components/ui/badge'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {PageSpinner} from '@/components/ui/spinner'
import {type ScriptureMatch, youtubeSearchUrl} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useQuery} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {ExternalLink} from 'lucide-react'
import {useState} from 'react'

const TYPE_COLORS: Record<string, string> = {
  original: '#ef4444',
  favorite: '#a855f7',
  guest: '#3b82f6',
  revisit: '#22c55e',
}

const TYPE_LABELS: Record<string, string> = {
  original: 'Original',
  favorite: 'Favorite',
  guest: 'Guest',
  revisit: 'Revisit',
}

const column = dataTableColumns<ScriptureMatch>()

const scriptureColumns = column.columns([
  column.display({
    id: 'reference',
    header: 'Reference',
    meta: {cellClassName: 'font-medium'},
    cell: ({row}) => row.original.reference,
  }),
  column.display({
    id: 'count',
    header: 'Times Used',
    meta: {headerClassName: 'text-right', cellClassName: 'text-right'},
    cell: ({row}) => <Badge variant={row.original.count > 2 ? 'destructive' : 'secondary'}>{row.original.count}</Badge>,
  }),
])

export function DevotionScripturesPage() {
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 300})
  const [selected, setSelected] = useState<ScriptureMatch | null>(null)

  const {data: duplicates, isLoading: dupsLoading} = useQuery(devotionsQueries.scriptureDuplicates())

  const {data: searchResults, isLoading: searchLoading} = useQuery({
    ...devotionsQueries.scriptureLookup(debouncedSearch),
    enabled: debouncedSearch.length >= 2,
  })

  const [page, setPage] = useState(1)
  const perPage = 50

  const isSearching = debouncedSearch.length >= 2
  const allData = isSearching ? searchResults : duplicates
  const loading = isSearching ? searchLoading : dupsLoading

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Scriptures</h2>
      </div>

      <Card size="sm">
        <CardContent>
          <div className="space-y-2">
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Type a verse to search, e.g. John 3:16, Romans 8, Psalm 23..."
              className="text-base"
            />
            {isSearching && !searchLoading && searchResults?.length === 0 && (
              <p className="text-sm font-medium text-green-600">This verse hasn't been used yet!</p>
            )}
          </div>
        </CardContent>

        {/* Table */}
        {loading ? (
          <CardContent>
            <PageSpinner />
          </CardContent>
        ) : !allData?.length ? (
          <CardContent>
            <p className="text-center text-muted-foreground py-8">
              {isSearching ? 'No matches found.' : 'No duplicate references found.'}
            </p>
          </CardContent>
        ) : (
          <DataTable
            data={allData}
            columns={scriptureColumns}
            getRowId={(group) => group.reference}
            paging={{page, onPageChange: setPage, pageSize: perPage, noun: 'scriptures'}}
            onRowClick={setSelected}
            containerClassName="overflow-x-auto border-t"
            footerClassName="px-4"
          />
        )}
      </Card>

      {/* Detail Modal */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{selected?.reference}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {selected?.devotions.map((d) => (
              <div key={d.id} className="flex items-center gap-3 py-2 border-b last:border-0">
                <Link
                  to="/devotions/$id"
                  params={{id: String(d.id)}}
                  className="text-primary hover:underline font-medium"
                  onClick={() => setSelected(null)}
                >
                  #{String(d.number).padStart(3, '0')}
                </Link>
                <span className="text-sm text-muted-foreground">
                  {new Date(d.date + 'T00:00:00').toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
                <Badge
                  variant="outline"
                  className="text-xs"
                  style={{borderColor: TYPE_COLORS[d.devotionType], color: TYPE_COLORS[d.devotionType]}}
                >
                  {TYPE_LABELS[d.devotionType] || d.devotionType}
                  {d.guestSpeaker ? ` - ${d.guestSpeaker}` : ''}
                </Badge>
                <span className="text-xs text-muted-foreground truncate flex-1">{d.bibleReference}</span>
                <a
                  href={youtubeSearchUrl(d.number)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
