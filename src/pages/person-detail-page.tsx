import {ConfirmDialog} from '@/components/confirm-dialog'
import {PersonEditForm} from '@/components/people/person-edit-form'
import {PersonSpecialsCard} from '@/components/specials/person-specials-card'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {SearchInput} from '@/components/ui/search-input'
import {InlineSpinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {addGroupMembers, createMacContact, deletePerson, removeGroupMembers} from '@/lib/api'
import {formatFullName} from '@/lib/format'
import {groupsQueries} from '@/lib/queries/groups'
import {peopleQueries} from '@/lib/queries/people'
import {queryKeys} from '@/lib/query-keys'
import {cn} from '@/lib/utils'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, getRouteApi, useNavigate} from '@tanstack/react-router'
import {ArrowLeft, Contact, MessageSquare, Trash2, UserMinus, UserPlus, X} from 'lucide-react'
import {useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

const routeApi = getRouteApi('/_app/people/$id')

type PersonGroup = {id: number; name: string}

const column = dataTableColumns<PersonGroup>()

function groupColumns(onRemove: (group: PersonGroup) => void) {
  return column.columns([
    column.display({
      id: 'name',
      header: 'Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => row.original.name,
    }),
    column.display({
      id: 'actions',
      header: 'Actions',
      meta: {headerClassName: 'w-16'},
      cell: ({row}) => (
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation()
            onRemove(row.original)
          }}
          title={`Remove from ${row.original.name}`}
        >
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      ),
    }),
  ])
}

export function PersonDetailPage() {
  const {id} = routeApi.useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [addGroupOpen, setAddGroupOpen] = useState(false)
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<number>>(new Set())
  const [groupSearch, setGroupSearch] = useState('')
  const [debouncedGroupSearch] = useDebouncedValue(groupSearch, {wait: 200})
  const [groupHighlight, setGroupHighlight] = useState(-1)
  const groupSearchRef = useRef<HTMLInputElement>(null)
  const [removeAllConfirmOpen, setRemoveAllConfirmOpen] = useState(false)

  const {data: person, isLoading} = useQuery({
    ...peopleQueries.detail(id ?? 0),
    enabled: !!id,
  })

  const deleteMutation = useMutation({
    mutationFn: () => deletePerson(Number(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      navigate({to: '/people'})
      toast.success('Person deleted')
    },
  })

  const contactMutation = useMutation({
    mutationFn: () => createMacContact(Number(id)),
    onSuccess: () => toast.success('Contact created in macOS Contacts'),
    onError: (err: Error) => toast.error(err.message),
  })

  const {data: allGroups} = useQuery({
    ...groupsQueries.list(),
    enabled: addGroupOpen,
  })

  const currentGroupIds = useMemo(() => new Set(person?.groups?.map((g) => g.id) || []), [person?.groups])
  const availableGroups = useMemo(
    () => allGroups?.filter((g) => !currentGroupIds.has(g.id)) || [],
    [allGroups, currentGroupIds],
  )

  const groupResults = useMemo(() => {
    const q = debouncedGroupSearch?.toLowerCase()
    return availableGroups.filter((g) => !selectedGroupIds.has(g.id) && (!q || g.name.toLowerCase().includes(q)))
  }, [debouncedGroupSearch, availableGroups, selectedGroupIds])

  const handleGroupKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setGroupHighlight((h) => Math.min(h + 1, groupResults.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setGroupHighlight((h) => Math.max(h - 1, 0))
    } else if (e.key === 'Enter' && groupHighlight >= 0 && groupResults[groupHighlight]) {
      e.preventDefault()
      setSelectedGroupIds((prev) => new Set([...prev, groupResults[groupHighlight].id]))
      setGroupSearch('')
      setGroupHighlight(-1)
    }
  }

  const invalidatePersonMembership = () => {
    queryClient.invalidateQueries({queryKey: queryKeys.person(id!)})
    queryClient.invalidateQueries({queryKey: queryKeys.groups})
    queryClient.invalidateQueries({queryKey: queryKeys.drafts()})
  }

  const addGroupMutation = useMutation({
    mutationFn: (groupIds: number[]) => Promise.all(groupIds.map((gid) => addGroupMembers(gid, [Number(id)]))),
    onSuccess: () => {
      invalidatePersonMembership()
      setAddGroupOpen(false)
      setSelectedGroupIds(new Set())
      setGroupSearch('')
      toast.success('Added to groups')
    },
  })

  const removeGroupMutation = useMutation({
    mutationFn: (groupId: number) => removeGroupMembers(groupId, [Number(id)]),
    onSuccess: () => {
      invalidatePersonMembership()
      toast.success('Removed from group')
    },
  })

  const removeGroup = removeGroupMutation.mutate
  const columns = useMemo(() => groupColumns((group) => removeGroup(group.id)), [removeGroup])

  if (isLoading) return <InlineSpinner />
  if (!person) return <div className="p-6">Person not found</div>

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate({to: '/people'})}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h2 className="text-2xl font-bold">{formatFullName(person)}</h2>
        <Badge
          variant={
            person.status === 'active' ? 'default' : person.status === 'do_not_contact' ? 'destructive' : 'secondary'
          }
        >
          {person.status === 'do_not_contact' ? 'do not contact' : person.status}
        </Badge>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <CardTitle>Details</CardTitle>
          <div className="flex flex-wrap gap-2">
            {!editing && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => contactMutation.mutate()}
              disabled={contactMutation.isPending}
            >
              <Contact className="h-4 w-4 mr-1" />
              Create Contact
            </Button>
            {person.phoneNumber ? (
              <Link to="/messages/compose" search={{recipientId: person.id}}>
                <Button size="sm">
                  <MessageSquare className="h-4 w-4 mr-1" />
                  Send Message
                </Button>
              </Link>
            ) : (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="sm" disabled>
                      <MessageSquare className="h-4 w-4 mr-1" />
                      Send Message
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>No phone number</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {editing ? (
            <PersonEditForm person={person} onDone={() => setEditing(false)} />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground">First Name</span>
                  <p>{person.firstName || '—'}</p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Last Name</span>
                  <p>{person.lastName || '—'}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground">Phone</span>
                  <p>
                    {person.phoneDisplay || person.phoneNumber || (
                      <span className="text-muted-foreground">No phone</span>
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">E.164</span>
                  <p className="font-mono text-sm">{person.phoneNumber || '—'}</p>
                </div>
              </div>
              {(person.birthMonth || person.birthDay || person.anniversaryMonth || person.anniversaryDay) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(person.birthMonth || person.birthDay) && (
                    <div>
                      <span className="text-sm text-muted-foreground">Birthday</span>
                      <p>
                        {person.birthMonth && person.birthDay
                          ? `${new Date(2000, person.birthMonth - 1).toLocaleString('default', {month: 'long'})} ${person.birthDay}`
                          : '—'}
                        {person.birthYear && person.birthMonth && person.birthDay
                          ? (() => {
                              const today = new Date()
                              let age = today.getFullYear() - person.birthYear
                              const hadBirthday =
                                today.getMonth() + 1 > person.birthMonth ||
                                (today.getMonth() + 1 === person.birthMonth && today.getDate() >= person.birthDay)
                              if (!hadBirthday) age--
                              return `, ${person.birthYear} (age ${age})`
                            })()
                          : ''}
                      </p>
                    </div>
                  )}
                  {(person.anniversaryMonth || person.anniversaryDay) && (
                    <div>
                      <span className="text-sm text-muted-foreground">Anniversary</span>
                      <p>
                        {person.anniversaryMonth && person.anniversaryDay
                          ? `${new Date(2000, person.anniversaryMonth - 1).toLocaleString('default', {month: 'long'})} ${person.anniversaryDay}`
                          : '—'}
                        {person.anniversaryYear && person.anniversaryMonth && person.anniversaryDay
                          ? (() => {
                              const today = new Date()
                              let years = today.getFullYear() - person.anniversaryYear
                              const hadAnniversary =
                                today.getMonth() + 1 > person.anniversaryMonth ||
                                (today.getMonth() + 1 === person.anniversaryMonth &&
                                  today.getDate() >= person.anniversaryDay)
                              if (!hadAnniversary) years--
                              return `, ${person.anniversaryYear} (${years} ${years === 1 ? 'year' : 'years'})`
                            })()
                          : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}
              {person.notes && (
                <div>
                  <span className="text-sm text-muted-foreground">Notes</span>
                  <p>{person.notes}</p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Groups */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <CardTitle>Groups</CardTitle>
          <div className="flex flex-wrap gap-2">
            {person.groups && person.groups.length > 0 && (
              <Button variant="destructive" size="sm" onClick={() => setRemoveAllConfirmOpen(true)}>
                <UserMinus className="h-4 w-4 mr-1" />
                Remove All
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedGroupIds(new Set())
                setGroupSearch('')
                setGroupHighlight(-1)
                setAddGroupOpen(true)
              }}
              disabled={!person.phoneNumber}
              title={!person.phoneNumber ? 'No phone number' : undefined}
            >
              <UserPlus className="h-4 w-4 mr-1" />
              Add to Group
            </Button>
          </div>
        </CardHeader>
        {person.groups && person.groups.length > 0 ? (
          <DataTable
            data={[...person.groups].sort((a, b) => a.name.localeCompare(b.name))}
            columns={columns}
            getRowId={(g) => String(g.id)}
            onRowClick={(g) => navigate({to: '/groups/$id', params: {id: String(g.id)}})}
            containerClassName="overflow-x-auto border-t"
          />
        ) : (
          <CardContent>
            <p className="text-muted-foreground text-sm">Not a member of any groups</p>
          </CardContent>
        )}
      </Card>

      <PersonSpecialsCard personId={Number(id)} />

      {/* Add to Group Dialog */}
      <Dialog open={addGroupOpen} onOpenChange={setAddGroupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add to Groups</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <SearchInput
              ref={groupSearchRef}
              placeholder="Search groups to add..."
              value={groupSearch}
              onChange={(v) => {
                setGroupSearch(v)
                setGroupHighlight(-1)
              }}
              onKeyDown={handleGroupKeyDown}
              hideShortcut
            />
            <div className="rounded-xl overflow-hidden bg-popover/70 backdrop-blur-2xl backdrop-saturate-150 shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10">
              <div className="max-h-36 overflow-auto p-1.5">
                {groupResults.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-3">
                    {debouncedGroupSearch ? 'No matching groups found' : 'All groups selected'}
                  </p>
                ) : (
                  groupResults.map((g, i) => (
                    <button
                      key={g.id}
                      ref={i === groupHighlight ? (el) => el?.scrollIntoView({block: 'nearest'}) : undefined}
                      type="button"
                      className={cn(
                        'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg cursor-pointer text-sm font-medium text-left',
                        i === groupHighlight ? 'bg-foreground/10' : 'hover:bg-foreground/10',
                      )}
                      onClick={() => {
                        setSelectedGroupIds((prev) => new Set([...prev, g.id]))
                        setGroupSearch('')
                        setGroupHighlight(-1)
                        groupSearchRef.current?.focus()
                      }}
                    >
                      <span>{g.name}</span>
                      {g.memberCount != null && (
                        <span className="text-muted-foreground ml-auto">
                          {g.memberCount} member{g.memberCount !== 1 ? 's' : ''}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
            {selectedGroupIds.size > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {availableGroups
                  .filter((g) => selectedGroupIds.has(g.id))
                  .map((g) => (
                    <Badge
                      key={g.id}
                      className="gap-1 cursor-pointer bg-teal-100 text-teal-800 hover:bg-teal-200 dark:bg-teal-900 dark:text-teal-200 dark:hover:bg-teal-800 border-0"
                      onClick={() =>
                        setSelectedGroupIds((prev) => {
                          const next = new Set(prev)
                          next.delete(g.id)
                          return next
                        })
                      }
                    >
                      {g.name}
                      <X className="h-3 w-3 ml-0.5" />
                    </Badge>
                  ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddGroupOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={selectedGroupIds.size === 0 || addGroupMutation.isPending}
              onClick={() => addGroupMutation.mutate([...selectedGroupIds])}
            >
              Add to {selectedGroupIds.size} Group
              {selectedGroupIds.size !== 1 ? 's' : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete */}
      <div className="pt-4">
        <Button variant="destructive" onClick={() => setDeleteConfirmOpen(true)}>
          <Trash2 className="h-4 w-4 mr-1" />
          Delete Person
        </Button>
      </div>
      <ConfirmDialog
        open={removeAllConfirmOpen}
        onOpenChange={setRemoveAllConfirmOpen}
        title={`Remove from all ${person.groups?.length || 0} groups?`}
        description="This will remove this person from every group they belong to."
        confirmLabel="Remove All"
        variant="destructive"
        onConfirm={() => {
          if (!person.groups) return
          Promise.all(person.groups.map((g) => removeGroupMembers(g.id, [Number(id)]))).then(() => {
            invalidatePersonMembership()
            setRemoveAllConfirmOpen(false)
            toast.success('Removed from all groups')
          })
        }}
      />
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Permanently delete this person?"
        description="This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  )
}
