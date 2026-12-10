import {ConfirmDialog} from '@/components/confirm-dialog'
import {HotkeyLabel} from '@/components/hotkey-label'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {SearchInput} from '@/components/ui/search-input'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {readPersistedState, usePersistedState} from '@/hooks/use-persisted-state'
import {type Person, createPerson, deletePerson, exportPeopleCSV, togglePersonStatus} from '@/lib/api'
import {formatDate} from '@/lib/date'
import {groupsQueries} from '@/lib/queries/groups'
import {type PeopleListParams, peopleQueries} from '@/lib/queries/people'
import {queryKeys} from '@/lib/query-keys'
import {cn, maskPhoneDisplay, phoneToE164} from '@/lib/utils'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {keepPreviousData, useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, getRouteApi, useNavigate} from '@tanstack/react-router'
import {
  Ban,
  BookUser,
  Download,
  EllipsisVertical,
  Plus,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import {useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

const routeApi = getRouteApi('/_app/people/')
const PAGE_SIZE = 50

type PeopleSort = 'createdAt' | 'firstName' | 'lastName'
type SortDir = 'asc' | 'desc'

const column = dataTableColumns<Person>()

function statusVariant(status: Person['status']) {
  return status === 'active' ? 'default' : status === 'do_not_contact' ? 'destructive' : 'secondary'
}

function monthDay(month: number | null, day: number | null, year: number | null) {
  if (!month || !day) return '—'
  const name = new Date(2000, month - 1).toLocaleString('default', {month: 'short'})
  return `${name} ${day}${year ? `, ${year}` : ''}`
}

function ageOf(person: Person) {
  if (!person.birthMonth || !person.birthDay || !person.birthYear) return '—'
  const today = new Date()
  let age = today.getFullYear() - person.birthYear
  const hadBirthday =
    today.getMonth() + 1 > person.birthMonth ||
    (today.getMonth() + 1 === person.birthMonth && today.getDate() >= person.birthDay)
  if (!hadBirthday) age--
  return age
}

function GroupBadges({person}: {person: Person}) {
  const sortedGroups = [...(person.groups ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const overflow = sortedGroups.slice(3)
  return (
    <div className="flex flex-wrap gap-1">
      {sortedGroups.slice(0, 3).map((g) => (
        <Badge key={g.id} variant="outline" className="text-xs">
          {g.name}
        </Badge>
      ))}
      {overflow.length > 0 && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="outline" className="text-xs cursor-default">
                +{overflow.length}
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              <ul className="text-xs space-y-0.5">
                {overflow.map((g) => (
                  <li key={g.id}>{g.name}</li>
                ))}
              </ul>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
    </div>
  )
}

const DATE_CELL = 'text-sm text-muted-foreground whitespace-nowrap'

/** The server sorts by these columns (the ids are its sort keys); the rest are display columns. */
function peopleColumns({onToggle, onDelete}: {onToggle: (person: Person) => void; onDelete: (person: Person) => void}) {
  return column.columns([
    column.accessor('firstName', {
      header: 'First Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({getValue}) => getValue() || <em className="text-muted-foreground">—</em>,
    }),
    column.accessor('lastName', {
      header: 'Last Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({getValue}) => getValue() || <em className="text-muted-foreground">—</em>,
    }),
    column.display({
      id: 'phone',
      header: 'Phone',
      meta: {cellClassName: 'text-muted-foreground'},
      cell: ({row}) => row.original.phoneDisplay || row.original.phoneNumber || <em>No phone</em>,
    }),
    column.display({
      id: 'status',
      header: 'Status',
      cell: ({row}) => (
        <Badge variant={statusVariant(row.original.status)}>
          {row.original.status === 'do_not_contact' ? 'do not contact' : row.original.status}
        </Badge>
      ),
    }),
    column.display({id: 'groups', header: 'Groups', cell: ({row}) => <GroupBadges person={row.original} />}),
    column.display({
      id: 'birthday',
      header: 'Birthday',
      meta: {cellClassName: DATE_CELL},
      cell: ({row}) => monthDay(row.original.birthMonth, row.original.birthDay, row.original.birthYear),
    }),
    column.display({id: 'age', header: 'Age', meta: {cellClassName: DATE_CELL}, cell: ({row}) => ageOf(row.original)}),
    column.display({
      id: 'anniversary',
      header: 'Anniversary',
      meta: {cellClassName: DATE_CELL},
      cell: ({row}) =>
        monthDay(row.original.anniversaryMonth, row.original.anniversaryDay, row.original.anniversaryYear),
    }),
    column.accessor('createdAt', {
      header: 'Date Added',
      sortDescFirst: true,
      meta: {cellClassName: DATE_CELL},
      cell: ({getValue}) => formatDate(getValue()),
    }),
    column.display({
      id: 'actions',
      header: 'Actions',
      meta: {headerClassName: 'w-24'},
      cell: ({row}) => {
        const person = row.original
        return (
          <div className="flex gap-1">
            {person.status === 'do_not_contact' ? (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" disabled>
                      <Ban className="h-4 w-4 text-destructive" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Do Not Contact</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggle(person)
                }}
                title={person.status === 'active' ? 'Deactivate' : 'Activate'}
              >
                {person.status === 'active' ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation()
                onDelete(person)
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

/** A duplicate group's people, in the Find Duplicates dialog. */
function duplicateColumns({withName, onView}: {withName: boolean; onView: () => void}) {
  return column.columns([
    ...(withName
      ? [
          column.display({
            id: 'name',
            header: 'Name',
            meta: {cellClassName: 'font-medium'},
            cell: ({row}) => [row.original.firstName, row.original.lastName].filter(Boolean).join(' ') || '—',
          }),
        ]
      : []),
    column.display({
      id: 'phone',
      header: 'Phone',
      meta: {cellClassName: 'text-muted-foreground'},
      cell: ({row}) => row.original.phoneDisplay || row.original.phoneNumber,
    }),
    column.display({
      id: 'status',
      header: 'Status',
      cell: ({row}) => (
        <Badge variant={statusVariant(row.original.status)}>
          {row.original.status === 'do_not_contact' ? 'DNC' : row.original.status}
        </Badge>
      ),
    }),
    column.display({
      id: 'view',
      header: '',
      meta: {headerClassName: 'w-16'},
      cell: ({row}) => (
        <Link
          to="/people/$id"
          params={{id: String(row.original.id)}}
          className="text-sm text-primary hover:underline"
          onClick={onView}
        >
          View
        </Link>
      ),
    }),
  ])
}

function peopleListParams(filters: {
  search: string
  statusFilter: string
  page: number
  sort: PeopleSort
  sortDir: SortDir
}): PeopleListParams {
  return {
    search: filters.search || undefined,
    status: filters.statusFilter === 'all' ? undefined : filters.statusFilter,
    page: filters.page,
    limit: PAGE_SIZE,
    sort: filters.sort,
    sortDir: filters.sortDir,
  }
}

/** The list query the page opens with, from the filters it keeps in localStorage. Its route's loader fetches it. */
export function storedPeopleListParams(): PeopleListParams {
  return peopleListParams({
    search: readPersistedState('people.search', ''),
    statusFilter: readPersistedState('people.statusFilter', 'all'),
    page: readPersistedState('people.page', 1),
    sort: readPersistedState<PeopleSort>('people.sort', 'createdAt'),
    sortDir: readPersistedState<SortDir>('people.sortDir', 'desc'),
  })
}

export function PeoplePage() {
  const navigate = useNavigate({from: '/people/'})
  const queryClient = useQueryClient()
  const [search, setSearch] = usePersistedState('people.search', '')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [statusFilter, setStatusFilter] = usePersistedState('people.statusFilter', 'all')
  const [page, setPage] = usePersistedState('people.page', 1)
  const addFromParam = routeApi.useSearch().add === 1
  const [addOpenLocal, setAddOpenLocal] = useState(false)
  const addOpen = addFromParam || addOpenLocal
  const setAddOpen = (open: boolean) => {
    if (open) {
      setSelectedGroupIds(new Set())
      setGroupSearch('')
      setGroupHighlight(-1)
    }
    setAddOpenLocal(open)
    if (!open && addFromParam) navigate({search: (prev) => ({...prev, add: undefined}), replace: true})
  }
  const [duplicatesOpen, setDuplicatesOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null)
  const [sort, setSort] = usePersistedState<PeopleSort>('people.sort', 'createdAt')
  const [sortDir, setSortDir] = usePersistedState<SortDir>('people.sortDir', 'desc')
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<number>>(new Set())
  const [groupSearch, setGroupSearch] = useState('')
  const [debouncedGroupSearch] = useDebouncedValue(groupSearch, {wait: 200})
  const [groupHighlight, setGroupHighlight] = useState(-1)
  const groupSearchRef = useRef<HTMLInputElement>(null)
  const [newPerson, setNewPerson] = useState({
    firstName: '',
    lastName: '',
    phoneNumber: '',
    phoneDisplay: '',
    birthMonth: null as number | null,
    birthDay: null as number | null,
    birthYear: null as number | null,
    anniversaryMonth: null as number | null,
    anniversaryDay: null as number | null,
    anniversaryYear: null as number | null,
  })

  const {data, isLoading} = useQuery({
    ...peopleQueries.list(peopleListParams({search: debouncedSearch, statusFilter, page, sort, sortDir})),
    // Keep the current rows on screen while a new search loads, so the search box stays mounted and focused.
    placeholderData: keepPreviousData,
  })

  const {data: duplicatesData, isLoading: duplicatesLoading} = useQuery({
    ...peopleQueries.duplicates(),
    enabled: duplicatesOpen,
  })

  const {data: groups} = useQuery(groupsQueries.list())

  const groupResults = useMemo(() => {
    if (!groups) return []
    const q = debouncedGroupSearch?.toLowerCase()
    return groups.filter((g) => !selectedGroupIds.has(g.id) && (!q || g.name.toLowerCase().includes(q)))
  }, [debouncedGroupSearch, groups, selectedGroupIds])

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

  const totalDuplicateGroups =
    (duplicatesData?.nameDuplicates.length || 0) + (duplicatesData?.phoneDuplicates.length || 0)

  const createMutation = useMutation({
    mutationFn: (data: Partial<Person> & {groupIds?: number[]}) => createPerson(data),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      queryClient.invalidateQueries({queryKey: queryKeys.groups})
      setAddOpen(false)
      setNewPerson({
        firstName: '',
        lastName: '',
        phoneNumber: '',
        phoneDisplay: '',
        birthMonth: null,
        birthDay: null,
        birthYear: null,
        anniversaryMonth: null,
        anniversaryDay: null,
        anniversaryYear: null,
      })
      setSelectedGroupIds(new Set())
      setGroupSearch('')
      toast.success('Person created')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: deletePerson,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      toast.success('Person deleted')
      setDeleteTarget(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const toggleMutation = useMutation({
    mutationFn: togglePersonStatus,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.people})
    },
  })

  const toggle = toggleMutation.mutate
  const columns = useMemo(
    () => peopleColumns({onToggle: (person) => toggle(person.id), onDelete: (person) => setDeleteTarget(person.id)}),
    [toggle, setDeleteTarget],
  )
  const tableSort: TableSort = {id: sort, desc: sortDir === 'desc'}
  const nameDuplicateColumns = useMemo(
    () => duplicateColumns({withName: false, onView: () => setDuplicatesOpen(false)}),
    [setDuplicatesOpen],
  )
  const phoneDuplicateColumns = useMemo(
    () => duplicateColumns({withName: true, onView: () => setDuplicatesOpen(false)}),
    [setDuplicatesOpen],
  )

  const handlePhoneDisplayChange = (value: string) => {
    const masked = maskPhoneDisplay(value)
    setNewPerson((p) => ({
      ...p,
      phoneDisplay: masked,
      phoneNumber: phoneToE164(masked),
    }))
  }

  const phoneDigits = newPerson.phoneDisplay.replace(/\D/g, '')
  const phoneValid = phoneDigits.length === 10

  const handleAddPerson = () => {
    if (phoneDigits.length > 0 && !phoneValid) {
      toast.error('Phone number must be 10 digits')
      return
    }
    createMutation.mutate({
      firstName: newPerson.firstName || null,
      lastName: newPerson.lastName || null,
      phoneNumber: newPerson.phoneNumber || null,
      phoneDisplay: newPerson.phoneDisplay || newPerson.phoneNumber || null,
      birthMonth: newPerson.birthMonth,
      birthDay: newPerson.birthDay,
      birthYear: newPerson.birthYear,
      anniversaryMonth: newPerson.anniversaryMonth,
      anniversaryDay: newPerson.anniversaryDay,
      anniversaryYear: newPerson.anniversaryYear,
      groupIds: selectedGroupIds.size > 0 ? [...selectedGroupIds] : undefined,
    })
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Contacts</h2>
        <div className="flex gap-2 items-center">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon">
                <EllipsisVertical className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-auto gap-0 p-1.5 space-y-0.5 bg-popover/70 backdrop-blur-2xl backdrop-saturate-150"
              align="end"
            >
              <button
                className="hidden md:flex w-full items-center gap-2.5 text-left text-sm font-medium px-3 py-2 rounded-2xl hover:bg-foreground/10 transition-colors cursor-pointer"
                onClick={async () => {
                  try {
                    await exportPeopleCSV()
                    toast.success('CSV exported')
                  } catch {
                    toast.error('Failed to export CSV')
                  }
                }}
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
              <button
                className="hidden md:flex w-full items-center gap-2.5 text-left text-sm font-medium px-3 py-2 rounded-2xl hover:bg-foreground/10 transition-colors cursor-pointer"
                onClick={() => navigate({to: '/import'})}
              >
                <Upload className="h-4 w-4" />
                Import CSV
              </button>
              <button
                className="flex w-full items-center gap-2.5 text-left text-sm font-medium px-3 py-2 rounded-2xl hover:bg-foreground/10 transition-colors cursor-pointer"
                onClick={() => navigate({to: '/import/contacts'})}
              >
                <BookUser className="h-4 w-4" />
                Import from Contacts
              </button>
              <button
                className="flex w-full items-center gap-2.5 text-left text-sm font-medium px-3 py-2 rounded-2xl hover:bg-foreground/10 transition-colors cursor-pointer"
                onClick={() => setDuplicatesOpen(true)}
              >
                <Users className="h-4 w-4" />
                Find Duplicates
              </button>
            </PopoverContent>
          </Popover>
          <Dialog open={duplicatesOpen} onOpenChange={setDuplicatesOpen}>
            <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  Find Duplicates
                  {duplicatesData && (
                    <Badge variant="secondary">
                      {totalDuplicateGroups} group{totalDuplicateGroups !== 1 ? 's' : ''}
                    </Badge>
                  )}
                </DialogTitle>
              </DialogHeader>
              {duplicatesLoading ? (
                <div className="text-center py-8 text-muted-foreground">Scanning for duplicates...</div>
              ) : totalDuplicateGroups === 0 ? (
                <div className="text-center py-8 text-muted-foreground">No duplicates found.</div>
              ) : (
                <div className="space-y-6">
                  {duplicatesData && duplicatesData.nameDuplicates.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                        Name Duplicates ({duplicatesData.nameDuplicates.length})
                      </h3>
                      {duplicatesData.nameDuplicates.map((group, i) => (
                        <div key={i} className="border rounded-lg p-3 space-y-2">
                          <p className="font-medium">{group.name}</p>
                          <DataTable
                            data={group.people}
                            columns={nameDuplicateColumns}
                            getRowId={(p) => String(p.id)}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  {duplicatesData && duplicatesData.phoneDuplicates.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                        Similar Phone Numbers ({duplicatesData.phoneDuplicates.length})
                      </h3>
                      {duplicatesData.phoneDuplicates.map((group, i) => (
                        <div key={i} className="border rounded-lg p-3">
                          <DataTable
                            data={group.people}
                            columns={phoneDuplicateColumns}
                            getRowId={(p) => String(p.id)}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </DialogContent>
          </Dialog>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add Person
                <kbd className="ml-2 pointer-events-none text-[10px] font-medium opacity-60 border rounded px-1 py-0.5">
                  <HotkeyLabel hotkey="Mod+P" />
                </kbd>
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
                <DialogTitle>Add Person</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>First Name</Label>
                  <Input
                    value={newPerson.firstName}
                    onChange={(e) => setNewPerson((p) => ({...p, firstName: e.target.value}))}
                  />
                </div>
                <div>
                  <Label>Last Name</Label>
                  <Input
                    value={newPerson.lastName}
                    onChange={(e) => setNewPerson((p) => ({...p, lastName: e.target.value}))}
                  />
                </div>
                <div>
                  <Label>Phone Number</Label>
                  <Input
                    value={newPerson.phoneDisplay}
                    onChange={(e) => handlePhoneDisplayChange(e.target.value)}
                    placeholder="(555) 123-4567"
                  />
                  {phoneDigits.length > 0 && !phoneValid && (
                    <p className="text-xs text-destructive mt-1">Must be 10 digits ({phoneDigits.length}/10)</p>
                  )}
                </div>
                <div>
                  <Label>E.164 Format</Label>
                  <p className="text-sm font-mono mt-1">{newPerson.phoneNumber || '—'}</p>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Birth Month</Label>
                    <SearchableSelect
                      value={newPerson.birthMonth ? String(newPerson.birthMonth) : ''}
                      onValueChange={(v) => setNewPerson((p) => ({...p, birthMonth: v ? Number(v) : null}))}
                      options={[
                        {value: '', label: 'None'},
                        ...Array.from({length: 12}, (_, i) => ({
                          value: String(i + 1),
                          label: new Date(2000, i).toLocaleString('default', {month: 'long'}),
                        })),
                      ]}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <Label>Birth Day</Label>
                    <SearchableSelect
                      value={newPerson.birthDay ? String(newPerson.birthDay) : ''}
                      onValueChange={(v) => setNewPerson((p) => ({...p, birthDay: v ? Number(v) : null}))}
                      options={[
                        {value: '', label: 'None'},
                        ...Array.from({length: 31}, (_, i) => ({value: String(i + 1), label: String(i + 1)})),
                      ]}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <Label>Birth Year</Label>
                    <Input
                      type="number"
                      value={newPerson.birthYear ?? ''}
                      onChange={(e) =>
                        setNewPerson((p) => ({...p, birthYear: e.target.value ? Number(e.target.value) : null}))
                      }
                      placeholder="Optional"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Anniversary Month</Label>
                    <SearchableSelect
                      value={newPerson.anniversaryMonth ? String(newPerson.anniversaryMonth) : ''}
                      onValueChange={(v) => setNewPerson((p) => ({...p, anniversaryMonth: v ? Number(v) : null}))}
                      options={[
                        {value: '', label: 'None'},
                        ...Array.from({length: 12}, (_, i) => ({
                          value: String(i + 1),
                          label: new Date(2000, i).toLocaleString('default', {month: 'long'}),
                        })),
                      ]}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <Label>Anniversary Day</Label>
                    <SearchableSelect
                      value={newPerson.anniversaryDay ? String(newPerson.anniversaryDay) : ''}
                      onValueChange={(v) => setNewPerson((p) => ({...p, anniversaryDay: v ? Number(v) : null}))}
                      options={[
                        {value: '', label: 'None'},
                        ...Array.from({length: 31}, (_, i) => ({value: String(i + 1), label: String(i + 1)})),
                      ]}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <Label>Anniversary Year</Label>
                    <Input
                      type="number"
                      value={newPerson.anniversaryYear ?? ''}
                      onChange={(e) =>
                        setNewPerson((p) => ({...p, anniversaryYear: e.target.value ? Number(e.target.value) : null}))
                      }
                      placeholder="Optional"
                    />
                  </div>
                </div>
                {groups && groups.length > 0 && (
                  <div className="space-y-2">
                    <Label>Groups</Label>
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
                        {groups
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
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAddPerson} disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filters + Table */}
      {isLoading ? (
        <PageSpinner />
      ) : (
        <>
          <Card size="sm">
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-3">
                <SearchInput
                  placeholder="Search name or phone..."
                  value={search}
                  onChange={(v) => {
                    setSearch(v)
                    setPage(1)
                  }}
                  onClear={() => setPage(1)}
                  containerClassName="sm:max-w-sm"
                />
                <Select
                  value={statusFilter}
                  onValueChange={(v) => {
                    setStatusFilter(v)
                    setPage(1)
                  }}
                >
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="do_not_contact">Do Not Contact</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
            <DataTable
              data={data?.data ?? []}
              columns={columns}
              getRowId={(p) => String(p.id)}
              sort={tableSort}
              onSortChange={(next) => {
                if (!next) return
                setSort(next.id as PeopleSort)
                setSortDir(next.desc ? 'desc' : 'asc')
              }}
              manualSorting
              paging={{page, onPageChange: setPage, pageSize: PAGE_SIZE, total: data?.total ?? 0, noun: 'people'}}
              onRowClick={(person) => navigate({to: '/people/$id', params: {id: String(person.id)}})}
              emptyMessage="No people found. Try importing from CSV or adding one manually."
              containerClassName="overflow-x-auto border-t"
              footerClassName="px-4"
            />
          </Card>
        </>
      )}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open: boolean) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete this person?"
        description="This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget !== null) deleteMutation.mutate(deleteTarget)
        }}
      />
    </div>
  )
}
