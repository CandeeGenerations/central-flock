import {PageHeader} from '@/components/page-header'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Input} from '@/components/ui/input'
import {Spinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {
  type DismissedContact,
  type MacContactMatch,
  dismissContacts,
  importMacContacts,
  undismissContact,
  updatePerson,
} from '@/lib/api'
import {contactsQueries} from '@/lib/queries/contacts'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {
  ArrowLeft,
  CheckCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Phone,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserPlus,
} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'

const contactColumn = dataTableColumns<MacContactMatch>()
const dismissedColumn = dataTableColumns<DismissedContact>()

export function ContactsImportPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const [showDismissed, setShowDismissed] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | 'new' | 'exists' | 'differs' | 'importable'>('importable')
  const [importResult, setImportResult] = useState<{created: number; updated: number; skipped: number} | null>(null)

  const {data, isLoading, error} = useQuery(contactsQueries.mac())

  const {data: dismissedData} = useQuery({
    ...contactsQueries.dismissed(),
    enabled: showDismissed,
  })

  const importMutation = useMutation({
    mutationFn: () => {
      if (!data) throw new Error('No contacts loaded')
      const toImport = data.contacts
        .filter((c) => selected.has(c.id))
        .map((c) => {
          const phone = c.phones[0]
          return {
            firstName: c.firstName,
            lastName: c.lastName,
            phoneNumber: phone?.normalized || '',
            phoneDisplay: phone?.value || '',
          }
        })
        .filter((c) => c.phoneNumber)
      return importMacContacts(toImport, skipDuplicates)
    },
    onSuccess: (result) => {
      setImportResult(result)
      setSelected(new Set())
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      // With skip-duplicates off, the import can update existing people, so refresh their pages too.
      queryClient.invalidateQueries({queryKey: queryKeys.person()})
      queryClient.invalidateQueries({queryKey: queryKeys.macContacts})
      toast.success(`Imported ${result.created} contacts`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const dismissMutation = useMutation({
    mutationFn: (contacts: MacContactMatch[]) =>
      dismissContacts(contacts.map((c) => ({contactId: c.id, firstName: c.firstName, lastName: c.lastName}))),
    onSuccess: (_result, contacts) => {
      setSelected((prev) => {
        const next = new Set(prev)
        contacts.forEach((c) => next.delete(c.id))
        return next
      })
      queryClient.invalidateQueries({queryKey: queryKeys.macContacts})
      queryClient.invalidateQueries({queryKey: queryKeys.dismissedContacts})
      toast.success(`Dismissed ${contacts.length} contact${contacts.length !== 1 ? 's' : ''}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const updateMutation = useMutation({
    mutationFn: (contact: MacContactMatch) => {
      if (!contact.existingPersonId) throw new Error('No existing person')
      return updatePerson(contact.existingPersonId, {
        firstName: contact.firstName || null,
        lastName: contact.lastName || null,
      })
    },
    onSuccess: (_person, contact) => {
      queryClient.invalidateQueries({queryKey: queryKeys.people})
      queryClient.invalidateQueries({queryKey: queryKeys.person(contact.existingPersonId!)})
      queryClient.invalidateQueries({queryKey: queryKeys.macContacts})
      toast.success('Contact updated')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const undismissMutation = useMutation({
    mutationFn: undismissContact,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.macContacts})
      queryClient.invalidateQueries({queryKey: queryKeys.dismissedContacts})
      toast.success('Contact restored')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const filtered = useMemo(() => {
    if (!data) return []
    return data.contacts.filter((c) => {
      if (statusFilter === 'importable') {
        if (c.matchStatus === 'exists') return false
      } else if (statusFilter !== 'all' && c.matchStatus !== statusFilter) {
        return false
      }
      if (!search) return true
      const q = search.toLowerCase()
      return (
        c.firstName.toLowerCase().includes(q) ||
        c.lastName.toLowerCase().includes(q) ||
        c.phones.some((p) => p.value.includes(q))
      )
    })
  }, [data, search, statusFilter])

  const counts = useMemo(() => {
    if (!data) return {new: 0, exists: 0, differs: 0}
    return {
      new: data.contacts.filter((c) => c.matchStatus === 'new').length,
      exists: data.contacts.filter((c) => c.matchStatus === 'exists').length,
      differs: data.contacts.filter((c) => c.matchStatus === 'differs').length,
    }
  }, [data])

  const selectableContacts = filtered.filter((c) => c.matchStatus !== 'exists')

  const toggleAll = () => {
    if (selected.size === selectableContacts.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(selectableContacts.map((c) => c.id)))
    }
  }

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const contactColumns = contactColumn.columns([
    contactColumn.display({
      id: 'select',
      header: () => (
        <Checkbox
          checked={selectableContacts.length > 0 && selected.size === selectableContacts.length}
          onCheckedChange={toggleAll}
        />
      ),
      meta: {headerClassName: 'w-10'},
      cell: ({row}) =>
        row.original.matchStatus !== 'exists' && (
          <Checkbox checked={selected.has(row.original.id)} onCheckedChange={() => toggleOne(row.original.id)} />
        ),
    }),
    contactColumn.display({
      id: 'name',
      header: 'Name',
      cell: ({row}) => {
        const contact = row.original
        return (
          <div>
            {contact.existingPersonId ? (
              <Link
                to="/people/$id"
                params={{id: String(contact.existingPersonId)}}
                className="font-medium text-primary hover:underline inline-flex items-center gap-1"
              >
                {contact.firstName} {contact.lastName}
                <ExternalLink className="h-3 w-3" />
              </Link>
            ) : (
              <span className="font-medium">
                {contact.firstName} {contact.lastName}
              </span>
            )}
            {contact.differences && (
              <div className="text-xs mt-1 space-y-0.5">
                {contact.differences.map((diff) => (
                  <div key={diff.field} className="text-orange-600 dark:text-orange-400">
                    <span className="font-medium">{diff.field === 'firstName' ? 'First' : 'Last'}:</span>{' '}
                    <span className="line-through opacity-60">{diff.existing}</span> <span>&rarr; {diff.contact}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      },
    }),
    contactColumn.display({
      id: 'phone',
      header: 'Phone',
      cell: ({row}) => (
        <div className="space-y-0.5">
          {row.original.phones.map((p, i) => (
            <div key={i} className="flex items-center gap-1.5 text-sm">
              <Phone className="h-3 w-3 text-muted-foreground" />
              <span>{p.value}</span>
              <span className="text-xs text-muted-foreground">({p.label})</span>
            </div>
          ))}
        </div>
      ),
    }),
    contactColumn.display({
      id: 'status',
      header: 'Status',
      cell: ({row}) => {
        const status = row.original.matchStatus
        if (status === 'exists')
          return (
            <Badge variant="outline" className="border-green-500 text-green-600">
              Imported
            </Badge>
          )
        if (status === 'differs')
          return (
            <Badge variant="outline" className="border-orange-500 text-orange-600">
              Differs
            </Badge>
          )
        return (
          <Badge variant="outline" className="border-blue-500 text-blue-600">
            New
          </Badge>
        )
      },
    }),
    contactColumn.display({
      id: 'actions',
      header: '',
      meta: {headerClassName: 'w-10'},
      cell: ({row}) => {
        const contact = row.original
        return (
          <div className="flex items-center gap-1">
            {contact.matchStatus === 'differs' && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 hover:bg-blue-100 dark:hover:bg-blue-950/30"
                      onClick={() => updateMutation.mutate(contact)}
                      disabled={updateMutation.isPending}
                    >
                      <RefreshCw className="h-4 w-4 text-blue-600" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Update contact in Central Flock</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {contact.matchStatus !== 'exists' && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="group/dismiss h-8 w-8 hover:bg-destructive"
                      onClick={() => dismissMutation.mutate([contact])}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground group-hover/dismiss:text-white" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Dismiss contact</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        )
      },
    }),
  ])

  const dismissedColumns = dismissedColumn.columns([
    dismissedColumn.display({
      id: 'name',
      header: 'Name',
      cell: ({row}) => `${row.original.firstName ?? ''} ${row.original.lastName ?? ''}`,
    }),
    dismissedColumn.display({
      id: 'dismissedAt',
      header: 'Dismissed',
      meta: {cellClassName: 'text-sm text-muted-foreground'},
      cell: ({row}) => new Date(row.original.dismissedAt).toLocaleDateString(),
    }),
    dismissedColumn.display({
      id: 'restore',
      header: '',
      meta: {headerClassName: 'w-10'},
      cell: ({row}) => (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => undismissMutation.mutate(row.original.contactId)}
              >
                <RotateCcw className="h-4 w-4 text-muted-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Restore contact</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ),
    }),
  ])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" />
        <span className="ml-3 text-muted-foreground">Loading contacts from macOS...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <PageHeader title="Import from Contacts" />
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive">
              Failed to load contacts. Make sure the app has permission to access Contacts in System Settings &gt;
              Privacy &amp; Security &gt; Contacts.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/people" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h2 className="text-2xl font-bold">Import from Contacts</h2>
      </div>

      {/* Import result */}
      {importResult && (
        <Card className="border-green-500">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-green-600">
              <CheckCircle className="h-5 w-5" />
              Import Complete
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-2xl font-bold">{importResult.created}</p>
                <p className="text-sm text-muted-foreground">Created</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{importResult.updated}</p>
                <p className="text-sm text-muted-foreground">Updated</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{importResult.skipped}</p>
                <p className="text-sm text-muted-foreground">Skipped</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stats + Filters */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={statusFilter === 'all' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setStatusFilter('all')}
        >
          All ({data?.total || 0})
        </Button>
        <Button
          variant={statusFilter === 'importable' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setStatusFilter('importable')}
        >
          Importable ({counts.new + counts.differs})
        </Button>
        <Button
          variant={statusFilter === 'new' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setStatusFilter('new')}
          className={
            statusFilter === 'new'
              ? ''
              : 'text-blue-600 border-blue-300 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/20'
          }
        >
          New ({counts.new})
        </Button>
        <Button
          variant={statusFilter === 'differs' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setStatusFilter('differs')}
          className={
            statusFilter === 'differs'
              ? ''
              : 'text-orange-600 border-orange-300 hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-orange-950/20'
          }
        >
          Needs Update ({counts.differs})
        </Button>
        <Button
          variant={statusFilter === 'exists' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setStatusFilter('exists')}
          className={
            statusFilter === 'exists'
              ? ''
              : 'text-green-600 border-green-300 hover:bg-green-50 hover:text-green-600 dark:hover:bg-green-950/20'
          }
        >
          Already Imported ({counts.exists})
        </Button>
      </div>

      {/* Search + actions */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Search contacts..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <div className="flex gap-2">
          {selected.size > 0 && (
            <>
              <Button
                variant="destructive"
                size="sm"
                className="hover:text-white"
                onClick={() => {
                  const toDismiss = data?.contacts.filter((c) => selected.has(c.id)) || []
                  dismissMutation.mutate(toDismiss)
                }}
                disabled={dismissMutation.isPending}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Dismiss ({selected.size})
              </Button>
              <Button size="sm" onClick={() => importMutation.mutate()} disabled={importMutation.isPending}>
                <UserPlus className="h-4 w-4 mr-1" />
                {importMutation.isPending ? 'Importing...' : `Import (${selected.size})`}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Skip duplicates toggle */}
      {selected.size > 0 && (
        <label className="flex items-center gap-2">
          <Checkbox checked={skipDuplicates} onCheckedChange={(v) => setSkipDuplicates(v === true)} />
          <span className="text-sm">Skip contacts that already exist (same phone number)</span>
        </label>
      )}

      {/* Contacts table */}
      <div className="border rounded-lg overflow-auto max-h-[60vh] bg-card">
        <DataTable
          data={filtered}
          columns={contactColumns}
          getRowId={(c) => c.id}
          rowClassName={(row) =>
            row.original.matchStatus === 'exists'
              ? 'bg-green-50 dark:bg-green-950/10'
              : row.original.matchStatus === 'differs'
                ? 'bg-orange-50 dark:bg-orange-950/20'
                : undefined
          }
          emptyMessage={search ? 'No contacts match your search' : 'No contacts found'}
        />
      </div>

      {/* Dismissed contacts section */}
      <div className="border-t pt-4">
        <button
          onClick={() => setShowDismissed(!showDismissed)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          {showDismissed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {showDismissed ? 'Hide' : 'Show'} dismissed contacts
          {dismissedData && ` (${dismissedData.total})`}
        </button>

        {showDismissed && dismissedData && (
          <div className="mt-3 border rounded-lg overflow-auto max-h-64 bg-card">
            <DataTable
              data={dismissedData.contacts}
              columns={dismissedColumns}
              getRowId={(dc) => String(dc.id)}
              emptyMessage="No dismissed contacts"
            />
          </div>
        )}
      </div>
    </div>
  )
}
