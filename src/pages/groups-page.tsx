import {ConfirmDialog} from '@/components/confirm-dialog'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {PRAYER_REQUEST_GROUP_WARNING, usePrayerRequest} from '@/hooks/use-prayer-request'
import {type Group, createGroup, deleteGroup, duplicateGroup} from '@/lib/api'
import {formatDate} from '@/lib/date'
import {groupsQueries} from '@/lib/queries/groups'
import {queryKeys} from '@/lib/query-keys'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, getRouteApi, useNavigate} from '@tanstack/react-router'
import {Copy, MessageSquare, Plus, Trash2} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'

const column = dataTableColumns<Group>()

interface GroupActions {
  onDuplicate: (group: Group) => void
  duplicating: boolean
  onDelete: (group: Group) => void
}

function groupColumns({onDuplicate, duplicating, onDelete}: GroupActions) {
  return column.columns([
    column.accessor('name', {
      header: 'Name',
      sortFn: 'text',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => (
        <>
          {row.original.name}
          {row.original.description && (
            <span className="text-muted-foreground font-normal"> ({row.original.description})</span>
          )}
        </>
      ),
    }),
    column.accessor((g) => g.memberCount ?? 0, {id: 'memberCount', header: 'Members', sortFn: 'basic'}),
    column.accessor('createdAt', {
      header: 'Created',
      sortFn: 'basic',
      meta: {cellClassName: 'text-muted-foreground text-sm whitespace-nowrap'},
      cell: ({getValue}) => formatDate(getValue()),
    }),
    column.display({
      id: 'actions',
      header: 'Actions',
      meta: {headerClassName: 'w-32'},
      cell: ({row}) => {
        const group = row.original
        return (
          <div className="flex gap-1">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link to="/messages/compose" search={{groupId: group.id}} onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon">
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                  </Link>
                </TooltipTrigger>
                <TooltipContent>Send message to group</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={duplicating}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDuplicate(group)
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Duplicate group</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation()
                onDelete(group)
              }}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        )
      },
    }),
  ])
}

const routeApi = getRouteApi('/_app/groups/')

export function GroupsPage() {
  const navigate = useNavigate({from: '/groups/'})
  const prayerRequest = usePrayerRequest()
  const queryClient = useQueryClient()
  const addFromParam = routeApi.useSearch().add === 1
  const [addOpenLocal, setAddOpenLocal] = useState(false)
  const addOpen = addFromParam || addOpenLocal
  const setAddOpen = (open: boolean) => {
    setAddOpenLocal(open)
    if (!open && addFromParam) navigate({search: (prev) => ({...prev, add: undefined}), replace: true})
  }
  const [newGroup, setNewGroup] = useState({name: '', description: ''})
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = usePersistedState('groups.page', 1)
  const pageSize = 25
  const [sort, setSort] = usePersistedState<TableSort>('groups.sort', {id: 'name', desc: false})
  const [deleteTarget, setDeleteTarget] = useState<{
    id: number
    name: string
  } | null>(null)

  const {data: groups, isLoading} = useQuery(groupsQueries.list())

  const filteredGroups = useMemo(() => {
    if (!groups) return []
    if (!debouncedSearch) return groups
    const q = debouncedSearch.toLowerCase()
    return groups.filter((g) => g.name.toLowerCase().includes(q) || (g.description || '').toLowerCase().includes(q))
  }, [groups, debouncedSearch])

  const createMutation = useMutation({
    mutationFn: () =>
      createGroup({
        name: newGroup.name,
        description: newGroup.description || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      setAddOpen(false)
      setNewGroup({name: '', description: ''})
      toast.success('Group created')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteGroup,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      toast.success('Group deleted')
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const duplicateMutation = useMutation({
    mutationFn: duplicateGroup,
    onSuccess: (group) => {
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      toast.success(`Group duplicated as "${group.name}"`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const duplicate = duplicateMutation.mutate
  const columns = useMemo(
    () =>
      groupColumns({
        onDuplicate: (group) => duplicate(group.id),
        duplicating: duplicateMutation.isPending,
        onDelete: (group) => setDeleteTarget({id: group.id, name: group.name}),
      }),
    [duplicate, duplicateMutation.isPending],
  )

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Groups</h2>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Create Group
            </Button>
          </DialogTrigger>
          <DialogContent
            onOpenAutoFocus={(e) => {
              e.preventDefault()
              const input = (e.target as HTMLElement).querySelector<HTMLInputElement>('input')
              input?.focus()
            }}
          >
            <DialogHeader>
              <DialogTitle>Create Group</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Name</Label>
                <Input value={newGroup.name} onChange={(e) => setNewGroup((g) => ({...g, name: e.target.value}))} />
              </div>
              <div>
                <Label>Description (optional)</Label>
                <Input
                  value={newGroup.description}
                  onChange={(e) => setNewGroup((g) => ({...g, description: e.target.value}))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending || !newGroup.name.trim()}
              >
                {createMutation.isPending ? 'Creating...' : 'Create'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : (
        <Card size="sm">
          <CardContent>
            <SearchInput
              placeholder="Search groups..."
              value={search}
              onChange={(v) => {
                setSearch(v)
                setPage(1)
              }}
              containerClassName="sm:max-w-sm"
            />
          </CardContent>
          <DataTable
            data={filteredGroups}
            columns={columns}
            getRowId={(g) => String(g.id)}
            sort={sort}
            onSortChange={setSort}
            paging={{page, onPageChange: setPage, pageSize, noun: 'groups'}}
            onRowClick={(group) => navigate({to: '/groups/$id', params: {id: String(group.id)}})}
            emptyMessage={
              groups?.length === 0 ? 'No groups yet. Create one or import from CSV.' : 'No groups match your search.'
            }
            containerClassName="overflow-x-auto border-t"
            footerClassName="px-4"
          />
        </Card>
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open: boolean) => {
          if (!open) setDeleteTarget(null)
        }}
        title={`Delete group "${deleteTarget?.name}"?`}
        description={
          deleteTarget && deleteTarget.id === prayerRequest.groupId
            ? `Members will not be deleted. ${PRAYER_REQUEST_GROUP_WARNING}`
            : 'Members will not be deleted.'
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </div>
  )
}
