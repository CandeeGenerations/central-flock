import {ConfirmDialog} from '@/components/confirm-dialog'
import {HotkeyLabel} from '@/components/hotkey-label'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {useSetToggle} from '@/hooks/use-set-toggle'
import {
  createTemplate,
  deleteDrafts,
  deleteMessages,
  duplicateDraft,
  duplicateMessage,
  resendFailedMessage,
} from '@/lib/api'
import type {Draft, Message, Person, TemplateVariable} from '@/lib/api'
import {formatDateTime} from '@/lib/date'
import {formatFullName} from '@/lib/format'
import {draftsQueries} from '@/lib/queries/drafts'
import {messagesQueries} from '@/lib/queries/messages'
import {peopleQueries} from '@/lib/queries/people'
import {queryKeys} from '@/lib/query-keys'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, getRouteApi, useNavigate} from '@tanstack/react-router'
import {AlertCircle, Bot, Copy, FileText, Pencil, Plus, RotateCcw, Trash2} from 'lucide-react'
import {useEffect, useMemo, useState} from 'react'
import {toast} from 'sonner'

const statusColors: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  completed: 'default',
  sending: 'secondary',
  pending: 'outline',
  cancelled: 'destructive',
  scheduled: 'secondary',
  past_due: 'destructive',
}

// Merged-tooltip overflow: when group names overflow OR extras exist, surface a single
// "+ N more" affordance whose tooltip sections groups and extras separately.
const INLINE_GROUPS_LIMIT = 2
function MessageRecipientsCell({msg}: {msg: Message}) {
  const groupNames = msg.groupNames ?? []
  const extraNames = msg.extraNames ?? []
  if (groupNames.length > 0) {
    const overflowGroupCount = Math.max(0, groupNames.length - INLINE_GROUPS_LIMIT)
    const inlineGroups = groupNames.slice(0, INLINE_GROUPS_LIMIT)
    const overflowGroups = groupNames.slice(INLINE_GROUPS_LIMIT)
    const moreCount = overflowGroupCount + extraNames.length
    if (moreCount === 0) return <>{inlineGroups.join(', ')}</>
    return (
      <>
        {inlineGroups.join(', ')} +{' '}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="underline decoration-dotted cursor-default">{moreCount} more</span>
            </TooltipTrigger>
            <TooltipContent>
              <div className="text-sm space-y-2">
                {overflowGroups.length > 0 && (
                  <div>
                    <div className="text-muted-foreground text-xs uppercase tracking-wide mb-0.5">Groups</div>
                    {overflowGroups.map((name, i) => (
                      <div key={`g-${i}`}>{name}</div>
                    ))}
                  </div>
                )}
                {extraNames.length > 0 && (
                  <div>
                    <div className="text-muted-foreground text-xs uppercase tracking-wide mb-0.5">Extras</div>
                    {extraNames.map((name, i) => (
                      <div key={`e-${i}`}>{name}</div>
                    ))}
                  </div>
                )}
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </>
    )
  }
  const names = msg.recipientNames ?? []
  if (names.length === 0) return <>{'\u2014'}</>
  if (names.length <= 2) return <>{names.join(', ')}</>
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="underline decoration-dotted cursor-default">
            {names[0]}, {names[1]} + {names.length - 2} more
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <div className="text-sm">
            {names.map((name, i) => (
              <div key={i}>{name}</div>
            ))}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

const routeApi = getRouteApi('/_app/messages/')

type UpcomingEvent = {
  person: Person
  type: 'birthday' | 'anniversary'
  month: number
  day: number
  year: number | null
  nextYear: number
  daysUntil: number
  age: number | null
}

const messageColumn = dataTableColumns<Message>()
const draftColumn = dataTableColumns<Draft>()
const upcomingColumn = dataTableColumns<UpcomingEvent>()

/** The message text, cut to 80 characters, with the whole text in a tooltip. */
function MessagePreview({text, label}: {text: string; label?: React.ReactNode}) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="truncate block">
            {label || (
              <>
                {text.substring(0, 80)}
                {text.length > 80 ? '...' : ''}
              </>
            )}
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-sm whitespace-pre-wrap">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

export function MessageHistoryPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate({from: '/messages/'})
  const activeTab = routeApi.useSearch().tab ?? 'sent'
  const setActiveTab = (tab: 'sent' | 'scheduled' | 'drafts' | 'upcoming') =>
    navigate({search: tab === 'sent' ? {} : {tab}, replace: true})
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const pageSize = 25
  const [sentPage, setSentPage] = useState(1)
  const [scheduledPage, setScheduledPage] = useState(1)
  const [draftsPage, setDraftsPage] = useState(1)
  const [upcomingPage, setUpcomingPage] = useState(1)

  // Sent messages state
  const {
    data: messages,
    isLoading: messagesLoading,
    refetch: refetchMessages,
  } = useQuery(messagesQueries.list(debouncedSearch))
  // Refetch when switching tabs so status changes (e.g. scheduled → sent) are reflected
  useEffect(() => {
    refetchMessages()
  }, [activeTab, refetchMessages])
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [confirmOpen, setConfirmOpen] = useState(false)

  const sentMessages = useMemo(
    () =>
      messages
        ?.filter(
          (m) =>
            m.source !== 'birthday_scheduler' &&
            (m.status === 'pending' || m.status === 'sending' || m.status === 'completed' || m.status === 'cancelled'),
        )
        .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)),
    [messages],
  )
  const [failedOnly, setFailedOnly] = useState(false)
  const failedCount = useMemo(() => sentMessages?.filter((m) => m.failedCount > 0).length ?? 0, [sentMessages])
  const visibleSentMessages = useMemo(
    () => (failedOnly ? sentMessages?.filter((m) => m.failedCount > 0) : sentMessages),
    [sentMessages, failedOnly],
  )
  const scheduledMessages = useMemo(
    () =>
      messages
        ?.filter((m) => m.status === 'scheduled' || m.status === 'past_due')
        .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '')),
    [messages],
  )

  // Drafts state
  const {data: drafts, isLoading: draftsLoading} = useQuery(draftsQueries.list(debouncedSearch))
  const [selectedDraftIds, setSelectedDraftIds] = useState<Set<number>>(new Set())
  const [draftConfirmOpen, setDraftConfirmOpen] = useState(false)

  // Birthdays & Anniversaries
  const {data: upcomingPeople} = useQuery({
    ...peopleQueries.list({limit: 1000}),
    enabled: activeTab === 'upcoming',
  })

  const sortedUpcomingEvents = useMemo(() => {
    if (!upcomingPeople) return []
    const today = new Date()
    const todayMonth = today.getMonth() + 1
    const todayDay = today.getDate()
    const thisYear = today.getFullYear()
    const todayDate = new Date(thisYear, todayMonth - 1, todayDay)

    const events: UpcomingEvent[] = []

    for (const p of upcomingPeople.data) {
      if (p.birthMonth != null && p.birthDay != null) {
        let next = new Date(thisYear, p.birthMonth - 1, p.birthDay)
        if (next < todayDate) next = new Date(thisYear + 1, p.birthMonth - 1, p.birthDay)
        const nextYear = next.getFullYear()
        const daysUntil = Math.round((next.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24))
        const age = p.birthYear ? nextYear - p.birthYear : null
        events.push({
          person: p,
          type: 'birthday',
          month: p.birthMonth,
          day: p.birthDay,
          year: p.birthYear,
          nextYear,
          daysUntil,
          age,
        })
      }
      if (p.anniversaryMonth != null && p.anniversaryDay != null) {
        let next = new Date(thisYear, p.anniversaryMonth - 1, p.anniversaryDay)
        if (next < todayDate) next = new Date(thisYear + 1, p.anniversaryMonth - 1, p.anniversaryDay)
        const nextYear = next.getFullYear()
        const daysUntil = Math.round((next.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24))
        const years = p.anniversaryYear ? nextYear - p.anniversaryYear : null
        events.push({
          person: p,
          type: 'anniversary',
          month: p.anniversaryMonth,
          day: p.anniversaryDay,
          year: p.anniversaryYear,
          nextYear,
          daysUntil,
          age: years,
        })
      }
    }

    return events.sort((a, b) => a.daysUntil - b.daysUntil)
  }, [upcomingPeople])

  const deleteMutation = useMutation({
    mutationFn: () => deleteMessages([...selectedIds]),
    onSuccess: (data) => {
      queryClient.invalidateQueries({queryKey: queryKeys.messages()})
      toast.success(`Deleted ${data.deleted} message${data.deleted !== 1 ? 's' : ''}`)
      setSelectedIds(new Set())
      setConfirmOpen(false)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to delete messages')
    },
  })

  const deleteDraftsMutation = useMutation({
    mutationFn: () => deleteDrafts([...selectedDraftIds]),
    onSuccess: (data) => {
      queryClient.invalidateQueries({queryKey: queryKeys.drafts()})
      toast.success(`Deleted ${data.deleted} draft${data.deleted !== 1 ? 's' : ''}`)
      setSelectedDraftIds(new Set())
      setDraftConfirmOpen(false)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to delete drafts')
    },
  })

  const duplicateDraftMutation = useMutation({
    mutationFn: (id: number) => duplicateDraft(id),
    onSuccess: (draft) => {
      queryClient.invalidateQueries({queryKey: queryKeys.drafts()})
      toast.success('Draft duplicated')
      navigate({to: '/messages/compose', search: {draftId: draft.id}})
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to duplicate draft')
    },
  })

  const duplicateMessageMutation = useMutation({
    mutationFn: (id: number) => duplicateMessage(id),
    onSuccess: (draft) => {
      queryClient.invalidateQueries({queryKey: queryKeys.drafts()})
      toast.success('Duplicated as draft')
      navigate({to: '/messages/compose', search: {draftId: draft.id}})
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to duplicate message')
    },
  })

  const resendFailedMutation = useMutation({
    mutationFn: (id: number) => resendFailedMessage(id),
    onSuccess: (data, id) => {
      queryClient.invalidateQueries({queryKey: queryKeys.messages()})
      queryClient.invalidateQueries({queryKey: queryKeys.message(id)})
      toast.success(`Resending to ${data.resent} failed recipient${data.resent === 1 ? '' : 's'}`)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to resend')
    },
  })

  const [saveTemplateMsg, setSaveTemplateMsg] = useState<Message | null>(null)
  const [templateName, setTemplateName] = useState('')

  const saveAsTemplateMutation = useMutation({
    mutationFn: () => {
      const msg = saveTemplateMsg!
      const builtIn = new Set(['firstName', 'lastName', 'fullName'])
      const varNames = new Set<string>()
      for (const m of msg.content.matchAll(/\{\{(\w+)\}\}/g)) {
        if (!builtIn.has(m[1])) varNames.add(m[1])
      }

      let dateVarNames = new Set<string>()
      if (msg.templateState) {
        try {
          const ts = JSON.parse(msg.templateState) as {dateValues?: Record<string, string>}
          if (ts.dateValues) dateVarNames = new Set(Object.keys(ts.dateValues))
        } catch {
          /* ignore */
        }
      }

      const customVariables: TemplateVariable[] = []
      for (const name of varNames) {
        customVariables.push({name, type: dateVarNames.has(name) ? 'date' : 'text'})
      }

      return createTemplate({
        name: templateName.trim(),
        content: msg.content,
        customVariables: customVariables.length > 0 ? JSON.stringify(customVariables) : null,
      })
    },
    onSuccess: (template) => {
      queryClient.invalidateQueries({queryKey: queryKeys.templates()})
      setSaveTemplateMsg(null)
      setTemplateName('')
      toast.success('Template created')
      navigate({to: '/templates/$id/edit', params: {id: String(template.id)}})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const toggleSelect = useSetToggle(setSelectedIds)

  const toggleAll = () => {
    const visible = activeTab === 'scheduled' ? scheduledMessages : visibleSentMessages
    if (!visible) return
    if (selectedIds.size === visible.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(visible.map((m) => m.id)))
    }
  }

  const toggleDraftSelect = useSetToggle(setSelectedDraftIds)

  const toggleAllDrafts = () => {
    if (!drafts) return
    if (selectedDraftIds.size === drafts.length) {
      setSelectedDraftIds(new Set())
    } else {
      setSelectedDraftIds(new Set(drafts.map((d) => d.id)))
    }
  }

  const getDraftRecipientInfo = (draft: Draft) => {
    const count = draft.recipientCount ?? 0
    const groupNames = draft.groupNames ?? []
    if (draft.recipientMode === 'group') {
      if (groupNames.length === 0) return 'No group selected'
      const extraNames = draft.extraNames ?? []
      const inlineGroups = groupNames.slice(0, INLINE_GROUPS_LIMIT)
      const overflowGroups = groupNames.slice(INLINE_GROUPS_LIMIT)
      const moreCount = overflowGroups.length + extraNames.length
      const prefix = `${inlineGroups.join(', ')} (${count})`
      if (moreCount === 0) return prefix
      return (
        <>
          {prefix} +{' '}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="underline decoration-dotted cursor-default">{moreCount} more</span>
              </TooltipTrigger>
              <TooltipContent>
                <div className="text-sm space-y-2">
                  {overflowGroups.length > 0 && (
                    <div>
                      <div className="text-muted-foreground text-xs uppercase tracking-wide mb-0.5">Groups</div>
                      {overflowGroups.map((name, i) => (
                        <div key={`g-${i}`}>{name}</div>
                      ))}
                    </div>
                  )}
                  {extraNames.length > 0 && (
                    <div>
                      <div className="text-muted-foreground text-xs uppercase tracking-wide mb-0.5">Extras</div>
                      {extraNames.map((name, i) => (
                        <div key={`e-${i}`}>{name}</div>
                      ))}
                    </div>
                  )}
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </>
      )
    }
    if (count > 0) {
      return `${count} individual${count !== 1 ? 's' : ''}`
    }
    return 'No recipients'
  }

  const getDraftStatus = (
    draft: Draft,
  ): {
    label: string
    variant: 'default' | 'secondary' | 'outline' | 'destructive'
  } => {
    const hasContent = !!draft.content?.trim()
    const hasRecipients =
      (draft.recipientMode === 'group' && (draft.groupIds?.length ?? 0) > 0) ||
      (draft.recipientMode === 'individual' && !!draft.selectedIndividualIds)
    if (hasContent && hasRecipients && draft.scheduledAt) return {label: 'Scheduled', variant: 'secondary'}
    if (hasContent && hasRecipients) return {label: 'Ready', variant: 'default'}
    if (!hasContent && !hasRecipients) return {label: 'Empty', variant: 'destructive'}
    return {label: 'Incomplete', variant: 'outline'}
  }

  const selectColumn = (visible: Message[] | undefined) =>
    messageColumn.display({
      id: 'select',
      header: () => (
        <Checkbox
          checked={visible && visible.length > 0 && selectedIds.size === visible.length}
          onCheckedChange={toggleAll}
        />
      ),
      meta: {headerClassName: 'w-10', stopRowClick: true},
      cell: ({row}) => (
        <Checkbox checked={selectedIds.has(row.original.id)} onCheckedChange={() => toggleSelect(row.original.id)} />
      ),
    })
  const previewColumn = messageColumn.display({
    id: 'message',
    header: 'Message',
    meta: {cellClassName: 'max-w-xs truncate'},
    cell: ({row}) => <MessagePreview text={row.original.renderedPreview || row.original.content} />,
  })
  const recipientsListColumn = messageColumn.display({
    id: 'recipientList',
    header: 'Recipients',
    meta: {cellClassName: 'text-muted-foreground'},
    cell: ({row}) => <MessageRecipientsCell msg={row.original} />,
  })
  const duplicateButton = (msg: Message) => (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={() => duplicateMessageMutation.mutate(msg.id)}>
            <Copy className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Duplicate as draft</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )

  const sentColumns = messageColumn.columns([
    selectColumn(visibleSentMessages),
    messageColumn.display({
      id: 'sentAt',
      header: 'Date Sent',
      meta: {cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
      cell: ({row}) => formatDateTime(row.original.completedAt || row.original.createdAt),
    }),
    previewColumn,
    messageColumn.display({
      id: 'counts',
      header: 'Recipients',
      cell: ({row}) => {
        const msg = row.original
        return (
          <>
            <span className="text-green-600">{msg.sentCount}</span>
            {msg.failedCount > 0 && <span className="text-red-500 ml-1">/ {msg.failedCount} failed</span>}
            <span className="text-muted-foreground"> of {msg.totalRecipients}</span>
          </>
        )
      },
    }),
    messageColumn.display({
      id: 'status',
      header: 'Status',
      cell: ({row}) => <Badge variant={statusColors[row.original.status] || 'outline'}>{row.original.status}</Badge>,
    }),
    recipientsListColumn,
    messageColumn.display({
      id: 'actions',
      header: 'Actions',
      meta: {headerClassName: 'w-16', stopRowClick: true},
      cell: ({row}) => {
        const msg = row.original
        return (
          <div className="flex">
            {msg.failedCount > 0 && (msg.status === 'completed' || msg.status === 'cancelled') && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={resendFailedMutation.isPending}
                      onClick={() => resendFailedMutation.mutate(msg.id)}
                    >
                      <RotateCcw className="h-4 w-4 text-red-500" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Resend to {msg.failedCount} failed</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {duplicateButton(msg)}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={() => setSaveTemplateMsg(msg)}>
                    <FileText className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Save as template</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        )
      },
    }),
  ])

  const scheduledColumns = messageColumn.columns([
    selectColumn(scheduledMessages),
    messageColumn.display({
      id: 'scheduledAt',
      header: 'Scheduled For',
      meta: {cellClassName: 'text-sm whitespace-nowrap'},
      cell: ({row}) =>
        row.original.status === 'past_due' ? (
          <span className="text-destructive">Past Due: {formatDateTime(row.original.scheduledAt!)}</span>
        ) : (
          <span className="text-muted-foreground">{formatDateTime(row.original.scheduledAt!)}</span>
        ),
    }),
    previewColumn,
    messageColumn.display({
      id: 'total',
      header: 'Recipients',
      cell: ({row}) => <span className="text-muted-foreground">{row.original.totalRecipients}</span>,
    }),
    messageColumn.display({
      id: 'status',
      header: 'Status',
      cell: ({row}) => (
        <Badge variant={statusColors[row.original.status] || 'outline'}>
          {row.original.status === 'past_due' ? 'past due' : row.original.status}
        </Badge>
      ),
    }),
    recipientsListColumn,
    messageColumn.display({
      id: 'actions',
      header: 'Actions',
      meta: {headerClassName: 'w-16', stopRowClick: true},
      cell: ({row}) => (
        <div className="flex gap-1">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigate({to: '/messages/compose', search: {editMessageId: row.original.id}})}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Edit scheduled message</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          {duplicateButton(row.original)}
        </div>
      ),
    }),
  ])

  const draftColumns = draftColumn.columns([
    draftColumn.display({
      id: 'select',
      header: () => (
        <Checkbox
          checked={drafts && drafts.length > 0 && selectedDraftIds.size === drafts.length}
          onCheckedChange={toggleAllDrafts}
        />
      ),
      meta: {headerClassName: 'w-10', stopRowClick: true},
      cell: ({row}) => (
        <Checkbox
          checked={selectedDraftIds.has(row.original.id)}
          onCheckedChange={() => toggleDraftSelect(row.original.id)}
        />
      ),
    }),
    draftColumn.display({
      id: 'scheduledAt',
      header: 'Scheduled',
      meta: {cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
      cell: ({row}) => (row.original.scheduledAt ? formatDateTime(row.original.scheduledAt) : '—'),
    }),
    draftColumn.display({
      id: 'message',
      header: 'Message',
      meta: {cellClassName: 'max-w-xs truncate'},
      cell: ({row}) => {
        const draft = row.original
        if (!draft.content) return draft.name || <span className="text-muted-foreground italic">Empty draft</span>
        return <MessagePreview text={draft.renderedPreview || draft.content} label={draft.name} />
      },
    }),
    draftColumn.display({
      id: 'recipients',
      header: 'Recipients',
      meta: {cellClassName: 'text-muted-foreground'},
      cell: ({row}) => getDraftRecipientInfo(row.original),
    }),
    draftColumn.display({
      id: 'status',
      header: 'Status',
      cell: ({row}) => {
        const status = getDraftStatus(row.original)
        return (
          <div className="flex flex-wrap items-center gap-1">
            <Badge variant={status.variant}>{status.label}</Badge>
            {row.original.botName && (
              <Badge variant="outline" className="gap-1 whitespace-nowrap">
                <Bot className="h-3 w-3" />
                from {row.original.botName}
              </Badge>
            )}
          </div>
        )
      },
    }),
    draftColumn.display({
      id: 'actions',
      header: 'Actions',
      meta: {headerClassName: 'w-16', stopRowClick: true},
      cell: ({row}) => (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={() => duplicateDraftMutation.mutate(row.original.id)}>
                <Copy className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Duplicate draft</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ),
    }),
  ])

  const upcomingColumns = upcomingColumn.columns([
    upcomingColumn.display({
      id: 'name',
      header: 'Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => formatFullName(row.original.person),
    }),
    upcomingColumn.display({
      id: 'type',
      header: 'Type',
      cell: ({row}) => (
        <Badge variant={row.original.type === 'birthday' ? 'default' : 'secondary'}>
          {row.original.type === 'birthday' ? 'Birthday' : 'Anniversary'}
        </Badge>
      ),
    }),
    upcomingColumn.display({
      id: 'date',
      header: 'Date',
      cell: ({row}) => {
        const event = row.original
        return `${new Date(2000, event.month - 1).toLocaleString('default', {month: 'long'})} ${event.day}, ${event.nextYear}`
      },
    }),
    upcomingColumn.display({
      id: 'age',
      header: 'Age / Years',
      cell: ({row}) => (row.original.age != null ? row.original.age : '—'),
    }),
    upcomingColumn.display({
      id: 'daysUntil',
      header: 'Days Until',
      cell: ({row}) => {
        const days = row.original.daysUntil
        return days === 0 ? (
          <Badge variant="default">Today!</Badge>
        ) : (
          <span>
            {days} day{days !== 1 ? 's' : ''}
          </span>
        )
      },
    }),
  ])

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Messages</h2>
        <div className="flex gap-2 flex-wrap">
          {(activeTab === 'sent' || activeTab === 'scheduled') && selectedIds.size > 0 && (
            <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="h-4 w-4 mr-2" />
              Delete ({selectedIds.size})
            </Button>
          )}
          {activeTab === 'drafts' && selectedDraftIds.size > 0 && (
            <Button variant="destructive" onClick={() => setDraftConfirmOpen(true)}>
              <Trash2 className="h-4 w-4 mr-2" />
              Delete ({selectedDraftIds.size})
            </Button>
          )}
          <Link to="/messages/compose">
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Compose
              <kbd className="ml-2 pointer-events-none text-[10px] font-medium opacity-60 border rounded px-1 py-0.5 hidden md:inline">
                <HotkeyLabel hotkey="Mod+J" />
              </kbd>
            </Button>
          </Link>
        </div>
      </div>

      {/* Search & Tabs */}
      <Card size="sm">
        <CardContent>
          <SearchInput
            placeholder={activeTab === 'drafts' ? 'Search drafts...' : 'Search messages...'}
            value={search}
            onChange={(v) => {
              setSearch(v)
              setSentPage(1)
              setScheduledPage(1)
              setDraftsPage(1)
              setUpcomingPage(1)
            }}
            containerClassName="sm:max-w-sm"
          />
          {activeTab === 'sent' && (
            <Button
              variant={failedOnly ? 'destructive' : 'outline'}
              size="sm"
              className="mt-3"
              onClick={() => {
                setFailedOnly((v) => !v)
                setSentPage(1)
                setSelectedIds(new Set())
              }}
              aria-pressed={failedOnly}
            >
              <AlertCircle className="h-4 w-4 mr-1" />
              Failed only
              <Badge variant="secondary" className="ml-2 text-xs">
                {failedCount}
              </Badge>
            </Button>
          )}
        </CardContent>

        {/* Tab toggle */}
        <div className="flex border-b">
          <button
            className={`flex-1 px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'sent'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('sent')}
          >
            Sent
            {sentMessages && sentMessages.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {sentMessages.length}
              </Badge>
            )}
          </button>
          <button
            className={`flex-1 px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'scheduled'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('scheduled')}
          >
            Scheduled
            {scheduledMessages && scheduledMessages.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {scheduledMessages.length}
              </Badge>
            )}
          </button>
          <button
            className={`flex-1 px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'drafts'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('drafts')}
          >
            Drafts
            {drafts && drafts.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {drafts.length}
              </Badge>
            )}
          </button>
          <button
            className={`flex-1 px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'upcoming'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('upcoming')}
          >
            Upcoming
            {sortedUpcomingEvents.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {sortedUpcomingEvents.length}
              </Badge>
            )}
          </button>
        </div>

        {/* Sent Messages Tab */}
        {activeTab === 'sent' && (
          <>
            {messagesLoading ? (
              <CardContent>
                <PageSpinner />
              </CardContent>
            ) : (
              <>
                <DataTable
                  data={visibleSentMessages ?? []}
                  columns={sentColumns}
                  getRowId={(m) => String(m.id)}
                  paging={{page: sentPage, onPageChange: setSentPage, pageSize, noun: 'messages'}}
                  onRowClick={(msg) => navigate({to: '/messages/$id', params: {id: String(msg.id)}})}
                  emptyMessage={
                    failedOnly ? (
                      'No messages with failed sends.'
                    ) : (
                      <>
                        No messages sent yet.{' '}
                        <Link to="/messages/compose" className="underline">
                          Compose one
                        </Link>
                      </>
                    )
                  }
                  containerClassName="overflow-x-auto border-t"
                  footerClassName="px-4"
                />
              </>
            )}
          </>
        )}

        {/* Scheduled Tab */}
        {activeTab === 'scheduled' && (
          <>
            {messagesLoading ? (
              <CardContent>
                <PageSpinner />
              </CardContent>
            ) : (
              <>
                <DataTable
                  data={scheduledMessages ?? []}
                  columns={scheduledColumns}
                  getRowId={(m) => String(m.id)}
                  paging={{page: scheduledPage, onPageChange: setScheduledPage, pageSize, noun: 'messages'}}
                  onRowClick={(msg) => navigate({to: '/messages/$id', params: {id: String(msg.id)}})}
                  emptyMessage="No scheduled messages."
                  containerClassName="overflow-x-auto border-t"
                  footerClassName="px-4"
                />
              </>
            )}
          </>
        )}

        {/* Drafts Tab */}
        {activeTab === 'drafts' && (
          <>
            {draftsLoading ? (
              <CardContent>
                <PageSpinner />
              </CardContent>
            ) : (
              <>
                <DataTable
                  data={drafts ?? []}
                  columns={draftColumns}
                  getRowId={(d) => String(d.id)}
                  paging={{page: draftsPage, onPageChange: setDraftsPage, pageSize, noun: 'drafts'}}
                  onRowClick={(draft) => navigate({to: '/messages/compose', search: {draftId: draft.id}})}
                  emptyMessage="No drafts saved yet."
                  containerClassName="overflow-x-auto border-t"
                  footerClassName="px-4"
                />
              </>
            )}
          </>
        )}

        {/* Upcoming Tab */}
        {activeTab === 'upcoming' && (
          <>
            <DataTable
              data={sortedUpcomingEvents}
              columns={upcomingColumns}
              getRowId={(e) => `${e.person.id}-${e.type}`}
              paging={{page: upcomingPage, onPageChange: setUpcomingPage, pageSize, noun: 'events'}}
              onRowClick={(event) => navigate({to: '/people/$id', params: {id: String(event.person.id)}})}
              emptyMessage="No birthdays or anniversaries recorded. Add them on individual people pages."
              containerClassName="overflow-x-auto border-t"
              footerClassName="px-4"
            />
          </>
        )}
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Delete ${selectedIds.size} message${selectedIds.size !== 1 ? 's' : ''}?`}
        description="This will permanently delete the selected messages and all associated recipient data. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
      <ConfirmDialog
        open={draftConfirmOpen}
        onOpenChange={setDraftConfirmOpen}
        title={`Delete ${selectedDraftIds.size} draft${selectedDraftIds.size !== 1 ? 's' : ''}?`}
        description="This will permanently delete the selected drafts. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteDraftsMutation.isPending}
        onConfirm={() => deleteDraftsMutation.mutate()}
      />

      <Dialog
        open={!!saveTemplateMsg}
        onOpenChange={(open) => {
          if (!open) {
            setSaveTemplateMsg(null)
            setTemplateName('')
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save as Template</DialogTitle>
            <DialogDescription>Create a reusable template from this message.</DialogDescription>
          </DialogHeader>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Template Name</label>
            <Input
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="e.g. Event Invitation"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && templateName.trim()) saveAsTemplateMutation.mutate()
              }}
            />
          </div>
          <DialogFooter>
            <Button
              onClick={() => saveAsTemplateMutation.mutate()}
              disabled={!templateName.trim() || saveAsTemplateMutation.isPending}
            >
              {saveAsTemplateMutation.isPending ? 'Creating...' : 'Create Template'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
