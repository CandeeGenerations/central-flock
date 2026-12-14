import {ConfirmDialog} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {Input} from '@/components/ui/input'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {PRAYER_REQUEST_TEMPLATE_WARNING, usePrayerRequest} from '@/hooks/use-prayer-request'
import {useSetToggle} from '@/hooks/use-set-toggle'
import {
  createGlobalVariable,
  deleteGlobalVariables,
  deleteTemplates,
  duplicateTemplate,
  updateGlobalVariable,
} from '@/lib/api'
import type {GlobalVariable, Template, TemplateVariable} from '@/lib/api'
import {formatDateTime} from '@/lib/date'
import {globalVariablesQueries} from '@/lib/queries/global-variables'
import {templatesQueries} from '@/lib/queries/templates'
import {queryKeys} from '@/lib/query-keys'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, useNavigate} from '@tanstack/react-router'
import {Calendar, Check, Copy, Pencil, Plus, Trash2, Type, X} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

const templateColumn = dataTableColumns<Template>()
const variableColumn = dataTableColumns<GlobalVariable>()

function parseVariables(json: string | null): TemplateVariable[] {
  if (!json) return []
  try {
    return JSON.parse(json)
  } catch {
    return []
  }
}

export function TemplatesPage() {
  const queryClient = useQueryClient()
  const prayerRequest = usePrayerRequest()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<'templates' | 'variables'>('templates')
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [sort, setSort] = useState<TableSort>({id: 'name', desc: false})
  const [page, setPage] = useState(1)
  const pageSize = 25

  const {data: templates, isLoading} = useQuery(templatesQueries.list(debouncedSearch))

  const {data: globalVariables} = useQuery(globalVariablesQueries.list())

  const deleteMutation = useMutation({
    mutationFn: () => deleteTemplates([...selectedIds]),
    onSuccess: (data) => {
      queryClient.invalidateQueries({queryKey: queryKeys.templates()})
      toast.success(`Deleted ${data.deleted} template${data.deleted !== 1 ? 's' : ''}`)
      setSelectedIds(new Set())
      setConfirmOpen(false)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to delete templates')
    },
  })

  const duplicateMutation = useMutation({
    mutationFn: (id: number) => duplicateTemplate(id),
    onSuccess: (template) => {
      queryClient.invalidateQueries({queryKey: queryKeys.templates()})
      toast.success('Template duplicated')
      navigate({to: '/templates/$id/edit', params: {id: String(template.id)}})
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to duplicate template')
    },
  })

  const toggleSelect = useSetToggle(setSelectedIds)

  const toggleAll = () => {
    if (!templates) return
    if (selectedIds.size === templates.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(templates.map((t) => t.id)))
    }
  }

  const templateColumns = templateColumn.columns([
    templateColumn.display({
      id: 'select',
      header: () => (
        <Checkbox
          checked={templates && templates.length > 0 && selectedIds.size === templates.length}
          onCheckedChange={toggleAll}
        />
      ),
      meta: {headerClassName: 'w-10'},
      cell: ({row}) => (
        <Checkbox checked={selectedIds.has(row.original.id)} onCheckedChange={() => toggleSelect(row.original.id)} />
      ),
    }),
    templateColumn.accessor('name', {header: 'Name', sortFn: 'text', meta: {cellClassName: 'font-medium'}}),
    templateColumn.display({
      id: 'content',
      header: 'Content',
      meta: {cellClassName: 'max-w-xs truncate text-muted-foreground'},
      cell: ({row}) => {
        const content = row.original.content
        return (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="truncate block">
                  {content.substring(0, 80)}
                  {content.length > 80 ? '...' : ''}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-sm whitespace-pre-wrap">
                {content}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )
      },
    }),
    templateColumn.display({
      id: 'variables',
      header: 'Variables',
      cell: ({row}) => (
        <div className="flex flex-wrap gap-1">
          {parseVariables(row.original.customVariables).map((v) => (
            <Badge key={v.name} variant="outline" className="gap-1 text-xs">
              {v.type === 'date' ? <Calendar className="h-3 w-3" /> : <Type className="h-3 w-3" />}
              {v.name}
            </Badge>
          ))}
        </div>
      ),
    }),
    templateColumn.accessor('updatedAt', {
      header: 'Last Updated',
      sortFn: 'basic',
      sortDescFirst: true,
      meta: {cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
      cell: ({getValue}) => formatDateTime(getValue()),
    }),
    templateColumn.display({
      id: 'actions',
      header: 'Actions',
      meta: {headerClassName: 'w-16'},
      cell: ({row}) => (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={() => duplicateMutation.mutate(row.original.id)}>
                <Copy className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Duplicate template</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ),
    }),
  ])
  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Templates</h2>
      </div>

      <Card size="sm">
        {/* Tab toggle */}
        <div className="flex border-b">
          <button
            className={`flex-1 px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'templates'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('templates')}
          >
            Templates
            {templates && templates.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {templates.length}
              </Badge>
            )}
          </button>
          <button
            className={`flex-1 px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'variables'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('variables')}
          >
            Variables
            {globalVariables && globalVariables.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {globalVariables.length}
              </Badge>
            )}
          </button>
        </div>

        {activeTab === 'templates' && (
          <>
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <SearchInput
                  placeholder="Search templates..."
                  value={search}
                  onChange={(v) => {
                    setSearch(v)
                    setPage(1)
                  }}
                  containerClassName="flex-1 sm:max-w-sm"
                />
                <div className="flex flex-wrap gap-2 shrink-0">
                  {selectedIds.size > 0 && (
                    <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete ({selectedIds.size})
                    </Button>
                  )}
                  <Link to="/templates/new">
                    <Button>
                      <Plus className="h-4 w-4 mr-2" />
                      Create Template
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>

            {isLoading ? (
              <CardContent>
                <PageSpinner />
              </CardContent>
            ) : (
              <>
                <DataTable
                  data={templates ?? []}
                  columns={templateColumns}
                  getRowId={(t) => String(t.id)}
                  sort={sort}
                  onSortChange={setSort}
                  paging={{page, onPageChange: setPage, pageSize, noun: 'templates'}}
                  onRowClick={(template, e) => {
                    if ((e.target as HTMLElement).closest('button')) return
                    navigate({to: '/templates/$id/edit', params: {id: String(template.id)}})
                  }}
                  emptyMessage={
                    <>
                      No templates yet.{' '}
                      <Link to="/templates/new" className="underline">
                        Create one
                      </Link>
                    </>
                  }
                  containerClassName="overflow-x-auto border-t"
                />
              </>
            )}
          </>
        )}

        {activeTab === 'variables' && <VariablesTab />}
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Delete ${selectedIds.size} template${selectedIds.size !== 1 ? 's' : ''}?`}
        description={
          prayerRequest.templateId != null && selectedIds.has(prayerRequest.templateId)
            ? `This will permanently delete the selected templates. This action cannot be undone. ${PRAYER_REQUEST_TEMPLATE_WARNING}`
            : 'This will permanently delete the selected templates. This action cannot be undone.'
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  )
}

function VariablesTab() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [editValue, setEditValue] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 25

  const {data: variables, isLoading} = useQuery(globalVariablesQueries.list(debouncedSearch))

  // Variables always list by name.
  const sortedVariables = useMemo(
    () => [...(variables ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [variables],
  )

  const toggleSelect = useSetToggle(setSelectedIds)

  const toggleAll = () => {
    if (!variables) return
    if (selectedIds.size === variables.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(variables.map((v) => v.id)))
    }
  }

  const updateMutation = useMutation({
    mutationFn: (variable: {id: number; name: string; value: string}) =>
      updateGlobalVariable(variable.id, {name: variable.name, value: variable.value}),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.globalVariables()})
      toast.success('Variable updated')
      setEditingId(null)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to update variable')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteGlobalVariables([...selectedIds]),
    onSuccess: (data) => {
      queryClient.invalidateQueries({queryKey: queryKeys.globalVariables()})
      toast.success(`Deleted ${data.deleted} variable${data.deleted !== 1 ? 's' : ''}`)
      setSelectedIds(new Set())
      setConfirmOpen(false)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to delete variables')
    },
  })

  const startEditing = (variable: GlobalVariable) => {
    setEditingId(variable.id)
    setEditName(variable.name)
    setEditValue(variable.value)
  }

  const handleUpdate = () => {
    if (editingId === null) return
    if (!editName.trim()) {
      toast.error('Variable name is required')
      return
    }
    updateMutation.mutate({id: editingId, name: editName.trim(), value: editValue})
  }

  const editingCell = (variable: GlobalVariable, value: string, onChange: (v: string) => void) =>
    editingId === variable.id ? (
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8"
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleUpdate()
          if (e.key === 'Escape') setEditingId(null)
        }}
      />
    ) : null

  const variableColumns = variableColumn.columns([
    variableColumn.display({
      id: 'select',
      header: () => (
        <Checkbox
          checked={variables && variables.length > 0 && selectedIds.size === variables.length}
          onCheckedChange={toggleAll}
        />
      ),
      meta: {headerClassName: 'w-10'},
      cell: ({row}) => (
        <Checkbox checked={selectedIds.has(row.original.id)} onCheckedChange={() => toggleSelect(row.original.id)} />
      ),
    }),
    variableColumn.display({
      id: 'name',
      header: 'Name',
      meta: {headerClassName: 'w-48'},
      cell: ({row}) =>
        editingCell(row.original, editName, setEditName) ?? (
          <Badge variant="outline" className="font-mono">{`{{${row.original.name}}}`}</Badge>
        ),
    }),
    variableColumn.display({
      id: 'value',
      header: 'Value',
      cell: ({row}) =>
        editingCell(row.original, editValue, setEditValue) ?? (
          <span className="block max-w-md truncate text-muted-foreground">{row.original.value}</span>
        ),
    }),
    variableColumn.display({
      id: 'updatedAt',
      header: 'Last Updated',
      meta: {headerClassName: 'w-44', cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
      cell: ({row}) => (editingId === row.original.id ? null : formatDateTime(row.original.updatedAt)),
    }),
    variableColumn.display({
      id: 'actions',
      header: '',
      meta: {headerClassName: 'w-20'},
      cell: ({row}) =>
        editingId === row.original.id ? (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={handleUpdate}
              disabled={updateMutation.isPending}
            >
              <Check className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingId(null)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => startEditing(row.original)}>
            <Pencil className="h-4 w-4" />
          </Button>
        ),
    }),
  ])
  return (
    <>
      <CardContent className="space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <SearchInput
            placeholder="Search variables..."
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(1)
            }}
            containerClassName="w-full sm:max-w-sm"
          />
          {selectedIds.size > 0 && (
            <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="h-4 w-4 mr-2" />
              Delete ({selectedIds.size})
            </Button>
          )}
        </div>

        <AddGlobalVariableForm />
      </CardContent>

      {isLoading ? (
        <CardContent>
          <div className="text-center py-8 text-muted-foreground">Loading...</div>
        </CardContent>
      ) : (
        <>
          <DataTable
            data={sortedVariables}
            columns={variableColumns}
            getRowId={(v) => String(v.id)}
            paging={{page, onPageChange: setPage, pageSize, noun: 'variables'}}
            emptyMessage="No global variables yet. Add one above."
            containerClassName="overflow-x-auto border-t"
          />
        </>
      )}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Delete ${selectedIds.size} variable${selectedIds.size !== 1 ? 's' : ''}?`}
        description="This will permanently delete the selected variables. Templates using them will show unresolved placeholders."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )
}

const globalVariableSchema = z.object({
  name: z.string().trim().min(1, 'Name the variable'),
  value: z.string(),
})

/** The name + value row that adds a global variable. Enter in either box adds it. */
function AddGlobalVariableForm() {
  const queryClient = useQueryClient()
  const createMutation = useMutation({
    mutationFn: (v: {name: string; value: string}) => createGlobalVariable(v),
    onSuccess: (_, v) => {
      queryClient.invalidateQueries({queryKey: queryKeys.globalVariables()})
      toast.success(`Variable "${v.name}" created`)
      form.reset()
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to create variable')
    },
  })
  const form = useAppForm({
    defaultValues: {name: '', value: ''},
    validators: {onSubmit: globalVariableSchema},
    onSubmit: ({value}) => createMutation.mutateAsync({name: value.name.trim(), value: value.value}).catch(() => {}),
  })

  return (
    <form
      className="flex gap-2 items-start"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="w-48">
        <form.AppField name="name">
          {(f) => <f.TextField aria-label="New variable name" placeholder="variableName" />}
        </form.AppField>
      </div>
      <div className="flex-1">
        <form.AppField name="value">
          {(f) => <f.TextField aria-label="New variable value" placeholder="Variable value..." />}
        </form.AppField>
      </div>
      <form.AppForm>
        <form.SubmitButton pendingLabel="Adding...">
          <Plus className="h-4 w-4 mr-2" />
          Add
        </form.SubmitButton>
      </form.AppForm>
    </form>
  )
}
