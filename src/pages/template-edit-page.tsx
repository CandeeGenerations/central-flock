import {ConfirmDialog} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {InlineSpinner} from '@/components/ui/spinner'
import {PRAYER_REQUEST_TEMPLATE_WARNING, usePrayerRequest} from '@/hooks/use-prayer-request'
import {createTemplate, deleteTemplates, updateTemplate} from '@/lib/api'
import type {Template, TemplateVariable} from '@/lib/api'
import {isEnterKey} from '@/lib/keyboard'
import {globalVariablesQueries} from '@/lib/queries/global-variables'
import {templatesQueries} from '@/lib/queries/templates'
import {queryKeys} from '@/lib/query-keys'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate, useParams, useRouter} from '@tanstack/react-router'
import {format} from 'date-fns'
import {Calendar, ChevronDown, ChevronRight, Globe, Save, Send, Trash2, Type, X} from 'lucide-react'
import {type ReactNode, useCallback, useRef, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

const RESERVED_NAMES = new Set(['firstName', 'lastName', 'fullName'])
const VAR_NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9]*$/

const templateSchema = z.object({
  name: z.string().trim().min(1, 'Give the template a name'),
  content: z.string(),
  customVariables: z.array(z.object({name: z.string(), type: z.enum(['text', 'date'])})),
})

function parseVariables(json: string | null | undefined): TemplateVariable[] {
  if (!json) return []
  try {
    return JSON.parse(json)
  } catch {
    return []
  }
}

// Both /templates/new (no id) and /templates/$id/edit.
export function TemplateEditPage() {
  const {id} = useParams({strict: false})
  const isEdit = !!id
  const {data: templateData, isLoading} = useQuery({...templatesQueries.detail(id ?? 0), enabled: isEdit})

  if (isEdit && isLoading) {
    return <InlineSpinner />
  }
  return <TemplateEditor key={templateData?.id ?? 'new'} id={isEdit ? Number(id) : null} template={templateData} />
}

function TemplateEditor({id, template}: {id: number | null; template: Template | undefined}) {
  const prayerRequest = usePrayerRequest()
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()
  const isEdit = id !== null

  const saveMutation = useMutation({
    mutationFn: async (value: z.infer<typeof templateSchema>) => {
      const payload = {
        name: value.name.trim(),
        content: value.content,
        customVariables: value.customVariables.length > 0 ? JSON.stringify(value.customVariables) : null,
      }
      return isEdit ? updateTemplate(id, payload) : createTemplate(payload)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({queryKey: queryKeys.templates()})
      if (isEdit) {
        queryClient.invalidateQueries({queryKey: queryKeys.template(id)})
      }
      toast.success(isEdit ? 'Template updated' : 'Template created')
      if (!isEdit) {
        // The edit route mounts its own page: hand it the saved template so it opens without a fetch.
        queryClient.setQueryData(queryKeys.template(saved.id), saved)
        navigate({to: '/templates/$id/edit', params: {id: String(saved.id)}, replace: true})
      }
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const form = useAppForm({
    defaultValues: {
      name: template?.name ?? '',
      content: template?.content ?? '',
      customVariables: parseVariables(template?.customVariables),
    },
    validators: {onChange: templateSchema},
    onSubmit: ({value}) => saveMutation.mutateAsync(value).catch(() => {}),
  })
  const content = useSelector(form.store, (s) => s.values.content)
  const customVariables = useSelector(form.store, (s) => s.values.customVariables)

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const deleteMutation = useMutation({
    mutationFn: () => deleteTemplates([Number(id)]),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.templates()})
      toast.success('Template deleted')
      navigate({to: '/templates'})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const removeVariable = (varName: string) => {
    form.setFieldValue('customVariables', (vars) => vars.filter((v) => v.name !== varName))
  }

  const {data: globalVariables} = useQuery(globalVariablesQueries.list())

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const insertVariable = useCallback(
    (varName: string) => {
      const text = `{{${varName}}}`
      const el = textareaRef.current
      if (!el) {
        form.setFieldValue('content', (c) => c + text)
        return
      }
      const start = el.selectionStart
      const end = el.selectionEnd
      form.setFieldValue('content', (c) => c.substring(0, start) + text + c.substring(end))
      requestAnimationFrame(() => {
        el.focus()
        const pos = start + text.length
        el.setSelectionRange(pos, pos)
      })
    },
    [form],
  )

  // Preview rendering
  const renderPreview = () => {
    let preview = content
      .replace(/\{\{firstName\}\}/g, 'John')
      .replace(/\{\{lastName\}\}/g, 'Doe')
      .replace(/\{\{fullName\}\}/g, 'John Doe')

    // Resolve global variables
    if (globalVariables) {
      for (const g of globalVariables) {
        preview = preview.replace(new RegExp(`\\{\\{${g.name}\\}\\}`, 'g'), g.value)
      }
    }

    for (const v of customVariables) {
      const placeholder = v.type === 'date' ? format(new Date(), 'MMMM d, yyyy') : `[${v.name}]`
      preview = preview.replace(new RegExp(`\\{\\{${v.name}\\}\\}`, 'g'), placeholder)
    }
    return preview
  }

  return (
    <form
      className="p-4 md:p-6"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button type="button" variant="ghost" size="icon" onClick={() => router.history.back()}>
          <X className="h-4 w-4" />
        </Button>
        <h2 className="text-xl font-semibold">{isEdit ? 'Edit Template' : 'Create Template'}</h2>
      </div>

      {/* Two-column layout: form + phone preview */}
      <div className="flex gap-8">
        {/* Left: Form */}
        <div className="flex-1 min-w-0 space-y-4 max-w-3xl">
          {/* === NAME Section === */}
          <Card>
            <CardHeader>
              <CardTitle>Template Name</CardTitle>
              <p className="text-sm text-muted-foreground">Give your template a descriptive name.</p>
            </CardHeader>
            <CardContent>
              <form.AppField name="name">
                {(f) => <f.TextField autoFocus aria-label="Template name" placeholder="e.g. Event Invitation" />}
              </form.AppField>
            </CardContent>
          </Card>

          {/* === MESSAGE Section === */}
          <Card>
            <CardHeader>
              <CardTitle>Message Body</CardTitle>
              <p className="text-sm text-muted-foreground">Compose your template message content.</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Variable insertion */}
              <div className="space-y-2">
                <VariableDropdown label="Person Variables">
                  <div className="flex flex-wrap gap-2 mt-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => insertVariable('firstName')}>
                      {'{{firstName}}'}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => insertVariable('lastName')}>
                      {'{{lastName}}'}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => insertVariable('fullName')}>
                      {'{{fullName}}'}
                    </Button>
                  </div>
                </VariableDropdown>

                <VariableDropdown label="Custom Variables" count={customVariables.length} defaultOpen>
                  <div className="space-y-3 mt-2">
                    <AddVariable
                      existing={customVariables.map((v) => v.name)}
                      onAdd={(v) => form.setFieldValue('customVariables', (vars) => [...vars, v])}
                    />
                    {customVariables.length > 0 && (
                      <>
                        <div className="flex flex-wrap gap-2">
                          {customVariables.map((v) => (
                            <Badge key={v.name} variant="secondary" className="gap-1 pr-1">
                              {v.type === 'date' ? <Calendar className="h-3 w-3" /> : <Type className="h-3 w-3" />}
                              {v.name}
                              <button
                                type="button"
                                className="ml-1 rounded-full hover:bg-destructive/20 p-0.5 cursor-pointer"
                                onClick={() => removeVariable(v.name)}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <span className="text-xs text-muted-foreground self-center mr-1">Insert:</span>
                          {customVariables.map((v) => (
                            <Button
                              key={v.name}
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => insertVariable(v.name)}
                            >
                              {v.type === 'date' ? (
                                <Calendar className="h-3 w-3 mr-1" />
                              ) : (
                                <Type className="h-3 w-3 mr-1" />
                              )}
                              {`{{${v.name}}}`}
                            </Button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </VariableDropdown>

                {globalVariables && globalVariables.length > 0 && (
                  <VariableDropdown label="Global Variables" count={globalVariables.length} defaultOpen>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {globalVariables.map((v) => (
                        <Button
                          key={v.name}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => insertVariable(v.name)}
                        >
                          <Globe className="h-3 w-3 mr-1" />
                          {`{{${v.name}}}`}
                        </Button>
                      ))}
                    </div>
                  </VariableDropdown>
                )}
              </div>

              <form.AppField name="content">
                {(f) => (
                  <f.TextareaField
                    ref={textareaRef}
                    aria-label="Message body"
                    rows={8}
                    className="min-h-48 md:min-h-0"
                    placeholder="Type your template message here..."
                  />
                )}
              </form.AppField>
            </CardContent>
          </Card>

          {/* Bottom actions */}
          <div className="flex items-center justify-between">
            {isEdit ? (
              <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmDeleteOpen(true)}>
                <Trash2 className="h-4 w-4 mr-1.5" />
                Delete
              </Button>
            ) : (
              <div />
            )}
            <form.AppForm>
              <form.SubmitButton size="sm" pendingLabel="Saving...">
                <Save className="h-4 w-4 mr-1.5" />
                {isEdit ? 'Update Template' : 'Create Template'}
              </form.SubmitButton>
            </form.AppForm>
          </div>
        </div>

        {/* Right: Phone Preview (desktop only) */}
        <div className="hidden lg:block w-[300px] shrink-0">
          <div className="sticky top-6">
            <div className="text-center mb-3">
              <p className="text-sm font-medium">SMS Preview</p>
              <p className="text-xs text-muted-foreground">John Doe</p>
            </div>
            {/* Phone mockup */}
            <div className="relative mx-auto w-[280px]">
              <div className="rounded-[2rem] border-[3px] border-foreground/20 bg-card shadow-xl overflow-hidden">
                {/* Status bar */}
                <div className="flex items-center justify-between px-6 pt-3 pb-1 text-[10px] text-muted-foreground">
                  <span>{format(new Date(), 'h:mm')}</span>
                  <div className="flex items-center gap-1">
                    <div className="flex gap-0.5">
                      <div className="w-1 h-1.5 bg-muted-foreground/60 rounded-sm" />
                      <div className="w-1 h-2 bg-muted-foreground/60 rounded-sm" />
                      <div className="w-1 h-2.5 bg-muted-foreground/60 rounded-sm" />
                      <div className="w-1 h-3 bg-muted-foreground/30 rounded-sm" />
                    </div>
                  </div>
                </div>
                {/* Contact header */}
                <div className="text-center py-3 border-b">
                  <div className="w-8 h-8 rounded-full bg-muted mx-auto mb-1 flex items-center justify-center">
                    <Type className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <p className="text-xs font-medium">John Doe</p>
                </div>
                {/* Messages area */}
                <div className="min-h-[320px] max-h-[400px] overflow-auto p-3 bg-muted/30">
                  {content ? (
                    <div className="flex justify-start">
                      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-muted px-3 py-2">
                        <p className="text-xs whitespace-pre-wrap leading-relaxed">{renderPreview()}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-[280px]">
                      <p className="text-xs text-muted-foreground">Message preview will appear here</p>
                    </div>
                  )}
                </div>
                {/* Input bar */}
                <div className="flex items-center gap-2 p-2 border-t bg-card">
                  <div className="flex-1 rounded-full bg-muted px-3 py-1.5">
                    <span className="text-[10px] text-muted-foreground">Your message</span>
                  </div>
                  <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center shrink-0">
                    <Send className="h-3 w-3 text-primary-foreground" />
                  </div>
                </div>
                {/* Home indicator */}
                <div className="flex justify-center py-2">
                  <div className="w-24 h-1 bg-foreground/20 rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete Template"
        description={
          id === prayerRequest.templateId
            ? `Are you sure you want to delete this template? This action cannot be undone. ${PRAYER_REQUEST_TEMPLATE_WARNING}`
            : 'Are you sure you want to delete this template? This action cannot be undone.'
        }
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </form>
  )
}

function VariableDropdown({
  label,
  count,
  defaultOpen = false,
  children,
}: {
  label: string
  count?: number
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div className="rounded-3xl bg-field ring-1 ring-foreground/5 dark:ring-foreground/10 overflow-hidden">
      <button
        type="button"
        className="flex items-center gap-2 w-full px-4 py-2.5 text-sm font-medium hover:bg-foreground/5 transition-colors cursor-pointer"
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        {label}
        {count !== undefined && count > 0 && (
          <Badge variant="secondary" className="text-xs">
            {count}
          </Badge>
        )}
      </button>
      {open && <div className="mx-2 mt-2 mb-2 rounded-2xl bg-card p-3">{children}</div>}
    </div>
  )
}

/**
 * The name + type row that adds a custom variable. Not a nested `<form>` (the editor is one): Enter
 * adds here and never saves the template.
 */
function AddVariable({existing, onAdd}: {existing: string[]; onAdd: (v: TemplateVariable) => void}) {
  const schema = z.object({
    name: z
      .string()
      .trim()
      .refine((n) => !n || VAR_NAME_REGEX.test(n), 'Letters and numbers only, starting with a letter')
      .refine((n) => !RESERVED_NAMES.has(n), 'That name is built in')
      .refine((n) => !existing.includes(n), 'That variable already exists'),
    type: z.enum(['text', 'date']),
  })
  const form = useAppForm({
    defaultValues: {name: '', type: 'text'} as z.input<typeof schema>,
    validators: {onChange: schema},
    onSubmit: ({value}) => {
      // A blank name adds nothing, and isn't an error.
      if (!value.name.trim()) return
      onAdd({name: value.name.trim(), type: value.type})
      form.reset({name: '', type: value.type})
    },
  })
  const type = useSelector(form.store, (s) => s.values.type)

  return (
    <div className="flex gap-2 items-start">
      <div className="flex-1">
        <form.AppField name="name">
          {(f) => (
            <f.TextField
              aria-label="New variable name"
              placeholder="variableName"
              onKeyDown={(e) => {
                if (isEnterKey(e)) {
                  e.preventDefault()
                  void form.handleSubmit()
                }
              }}
            />
          )}
        </form.AppField>
      </div>
      <Select value={type} onValueChange={(v) => form.setFieldValue('type', v as 'text' | 'date')}>
        <SelectTrigger className="w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="text">Text</SelectItem>
          <SelectItem value="date">Date</SelectItem>
        </SelectContent>
      </Select>
      <Button type="button" onClick={() => void form.handleSubmit()}>
        Add
      </Button>
    </div>
  )
}
