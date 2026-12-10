import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Calendar} from '@/components/ui/calendar'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DateTimePicker} from '@/components/ui/date-time-picker'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {MultiSelect} from '@/components/ui/multi-select'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {SearchInput} from '@/components/ui/search-input'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {Separator} from '@/components/ui/separator'
import {Textarea} from '@/components/ui/textarea'
import {usePrayerRequest} from '@/hooks/use-prayer-request'
import {useSetToggle} from '@/hooks/use-set-toggle'
import {useUnsentAutosave} from '@/hooks/use-unsent-message'
import {createDraft, deleteDrafts, sendMessage, updateDraft, updateMessage} from '@/lib/api'
import type {Draft, TemplateVariable} from '@/lib/api'
import {BATCH_DEFAULTS} from '@/lib/constants'
import {formatFullName, renderTemplate} from '@/lib/format'
import {draftsQueries} from '@/lib/queries/drafts'
import {globalVariablesQueries} from '@/lib/queries/global-variables'
import {groupsQueries} from '@/lib/queries/groups'
import {messagesQueries} from '@/lib/queries/messages'
import {peopleQueries} from '@/lib/queries/people'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {templatesQueries} from '@/lib/queries/templates'
import {queryKeys} from '@/lib/query-keys'
import {addRsvpEntries, checkMissingRsvpEntries} from '@/lib/rsvp-api'
import {clearUnsent, readUnsent, unsentKey} from '@/lib/unsent-message'
import {cn} from '@/lib/utils'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQueries, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useLocation, useNavigate, useRouter} from '@tanstack/react-router'
import {format} from 'date-fns'
import {
  CalendarIcon,
  ChevronDown,
  ChevronRight,
  Globe,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Type,
  Users,
  X,
  Zap,
} from 'lucide-react'
import {type ReactNode, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

const DATE_FORMATS = [
  {format: 'MMMM d'},
  {format: 'MMMM do'},
  {format: 'MMMM d, yyyy'},
  {format: 'M/d/yyyy'},
  {format: 'EEE MMM d'},
  {format: 'EEEE, MMMM d'},
  {format: 'EEEE, MMMM do'},
  {format: 'EEEE, MMMM d, yyyy'},
  {format: 'd', suffix: ' (day only)'},
  {format: 'do', suffix: ' (day only)'},
  {format: 'MMMM', suffix: ' (month only)'},
  {format: 'MMM', suffix: ' (month short)'},
  {format: 'yyyy', suffix: ' (year only)'},
]

const TIME_FORMATS = [
  {format: 'h:mm a'},
  {format: 'h:mma'},
  {format: 'h a'},
  {format: 'ha'},
  {format: 'HH:mm'},
  {format: 'h'},
]

function getTimeFormatOptions() {
  const sample = new Date()
  sample.setHours(13, 30, 0, 0)
  return TIME_FORMATS.map(({format: fmt}) => ({label: format(sample, fmt), format: fmt}))
}

function getDateFormatOptions(date: Date) {
  return DATE_FORMATS.map(({format: fmt, suffix}: {format: string; suffix?: string}) => ({
    label: format(date, fmt) + (suffix ?? ''),
    format: fmt,
  }))
}

function parseIdList(raw: string | null): number[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/**
 * What a page hands the compose form in history state rather than the URL: Duplicate on a message,
 * and Send Message / Send Invites on an RSVP list. Read once, when the form mounts.
 */
declare module '@tanstack/react-router' {
  interface HistoryState {
    content?: string
    groupIds?: number[]
    excludeIds?: number[]
    selectedIndividualIds?: number[]
    rsvpListId?: number
  }
}

const routeApi = getRouteApi('/_app/messages/compose')

/**
 * The compose route's component. The form is initialized from its context (a Draft, a scheduled
 * message, a Prayer Request, or a plain new message), so switching context has to remount it:
 * pressing the Prayer Request shortcut while already composing must re-run the prefill. Keyed on
 * the context alone, so an unrelated search change does not throw the form away.
 */
export function MessageComposeRoute() {
  const key = routeApi.useSearch({
    select: (s) =>
      s.editMessageId
        ? `msg:${s.editMessageId}`
        : s.draftId
          ? `draft:${s.draftId}`
          : s.prayerRequest === 1
            ? 'prayer-request'
            : 'new',
  })
  return <MessageComposePage key={key} />
}

function MessageComposePage() {
  const search = routeApi.useSearch()
  const navigate = useNavigate({from: '/messages/compose'})
  const router = useRouter()
  const dupState = useLocation({select: (l) => l.state})
  const queryClient = useQueryClient()

  const draftIdParam = search.draftId ?? null
  const editMessageId = search.editMessageId != null ? String(search.editMessageId) : null
  const isPrayerRequest = search.prayerRequest === 1
  const prayerRequest = usePrayerRequest()
  const presetGroupIdParam = search.groupId
  const initialGroupIds: number[] = (() => {
    if (dupState?.groupIds?.length) return dupState.groupIds
    if (presetGroupIdParam) return [presetGroupIdParam]
    return []
  })()
  const presetRecipientId = search.recipientId
  const presetPersonIds = String(search.personIds ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n))

  const [recipientMode, setRecipientMode] = useState<'group' | 'individual'>(
    presetRecipientId || presetPersonIds.length > 0 || dupState?.selectedIndividualIds?.length ? 'individual' : 'group',
  )
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>(initialGroupIds)
  const [content, setContent] = useState(dupState?.content || '')
  const [messageTab, setMessageTab] = useState<'edit' | 'preview'>('edit')
  const [excludeIds, setExcludeIds] = useState<Set<number>>(() => new Set(dupState?.excludeIds || []))
  const [excludeSearch, setExcludeSearch] = useState('')
  const [debouncedExcludeSearch] = useDebouncedValue(excludeSearch, {wait: 250})
  const [excludeHighlight, setExcludeHighlight] = useState(-1)
  const excludeSearchRef = useRef<HTMLInputElement>(null)
  const [batchSize] = useState<number>(BATCH_DEFAULTS.batchSize)
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [missingRsvpDialog, setMissingRsvpDialog] = useState<{open: boolean; missingPersonIds: number[]}>({
    open: false,
    missingPersonIds: [],
  })
  const [batchDelayMs] = useState<number>(BATCH_DEFAULTS.batchDelayMs)
  const [scheduledAt, setScheduledAt] = useState('')
  const [sendTimeMode, setSendTimeMode] = useState<'now' | 'schedule'>('now')
  const [currentDraftId, setCurrentDraftId] = useState<number | null>(draftIdParam)
  const [individualSearch, setIndividualSearch] = useState('')
  const [debouncedIndividualSearch] = useDebouncedValue(individualSearch, {wait: 250})
  const [individualHighlight, setIndividualHighlight] = useState(-1)
  const individualSearchRef = useRef<HTMLInputElement>(null)
  const [selectedIndividualIds, setSelectedIndividualIds] = useState<Set<number>>(() => {
    if (dupState?.selectedIndividualIds?.length) return new Set(dupState.selectedIndividualIds)
    if (presetPersonIds.length > 0) return new Set(presetPersonIds)
    return presetRecipientId ? new Set([presetRecipientId]) : new Set()
  })

  const [rsvpListId, setRsvpListId] = useState<number | null>(dupState?.rsvpListId ?? null)
  const {data: rsvpContext} = useQuery({...rsvpQueries.context(rsvpListId ?? 0), enabled: !!rsvpListId})

  // Template state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('')
  const [activeTemplateVars, setActiveTemplateVars] = useState<TemplateVariable[]>([])
  const [customVarValues, setCustomVarValues] = useState<Record<string, string>>({})
  const [dateValues, setDateValues] = useState<Record<string, Date | undefined>>({})
  const [dateFormats, setDateFormats] = useState<Record<string, string>>({})
  const [rsvpDateFormat, setRsvpDateFormat] = useState('EEEE, MMMM do')
  const [rsvpTimeFormat, setRsvpTimeFormat] = useState('h:mm a')

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const insertAtCursor = useCallback(
    (text: string) => {
      const el = textareaRef.current
      if (!el) {
        setContent((c) => c + text)
        return
      }
      const start = el.selectionStart
      const end = el.selectionEnd
      setContent((c) => c.substring(0, start) + text + c.substring(end))
      // Restore cursor position after the inserted text
      requestAnimationFrame(() => {
        el.focus()
        const pos = start + text.length
        el.setSelectionRange(pos, pos)
      })
    },
    [setContent],
  )

  const toggleExclude = useSetToggle(setExcludeIds)
  const toggleIndividual = useSetToggle(setSelectedIndividualIds)

  const {data: draftData} = useQuery({
    ...draftsQueries.detail(currentDraftId ?? 0),
    enabled: !!currentDraftId,
  })
  const {data: templatesList} = useQuery(templatesQueries.list())

  // Populate form from loaded draft (render-time state adjustment — React-recommended pattern)
  const [loadedDraftId, setLoadedDraftId] = useState<number | null>(null)
  if (draftData && templatesList && loadedDraftId !== draftData.id) {
    setLoadedDraftId(draftData.id)
    setContent(draftData.content || '')
    setRecipientMode(draftData.recipientMode || 'group')
    setSelectedGroupIds(draftData.groupIds ?? [])
    setScheduledAt(draftData.scheduledAt || '')
    setRsvpListId(draftData.rsvpListId ?? null)
    if (draftData.scheduledAt) setSendTimeMode('schedule')
    if (draftData.excludeIds) {
      try {
        setExcludeIds(new Set(JSON.parse(draftData.excludeIds)))
      } catch {
        /* ignore */
      }
    }
    if (draftData.selectedIndividualIds) {
      try {
        setSelectedIndividualIds(new Set(JSON.parse(draftData.selectedIndividualIds)))
      } catch {
        /* ignore */
      }
    }
    if (draftData.templateState) {
      try {
        const ts = JSON.parse(draftData.templateState) as {
          templateId: number
          customVarValues: Record<string, string>
          dateValues: Record<string, string>
          dateFormats: Record<string, string>
        }
        setSelectedTemplateId(String(ts.templateId))
        setCustomVarValues(ts.customVarValues || {})
        setDateFormats(ts.dateFormats || {})
        const parsedDates: Record<string, Date | undefined> = {}
        for (const [key, iso] of Object.entries(ts.dateValues || {})) {
          if (iso) parsedDates[key] = new Date(iso)
        }
        setDateValues(parsedDates)
        // Derive activeTemplateVars from the template
        const template = templatesList?.find((t) => t.id === ts.templateId)
        if (template?.customVariables) {
          try {
            setActiveTemplateVars(JSON.parse(template.customVariables))
          } catch {
            /* ignore */
          }
        }
      } catch {
        /* ignore */
      }
    } else {
      setSelectedTemplateId('')
      setActiveTemplateVars([])
      setCustomVarValues({})
      setDateValues({})
      setDateFormats({})
    }
  }

  // Edit mode: fetch existing message and populate form
  const {data: editMessageData} = useQuery({
    ...messagesQueries.detail(editMessageId ?? 0),
    enabled: !!editMessageId,
  })

  const [loadedEditMessageId, setLoadedEditMessageId] = useState<number | null>(null)
  if (editMessageData && templatesList && loadedEditMessageId !== editMessageData.id) {
    setLoadedEditMessageId(editMessageData.id)
    setContent(editMessageData.content || '')
    setSelectedGroupIds(editMessageData.groupIds ?? [])
    setRecipientMode(editMessageData.groupIds.length > 0 ? 'group' : 'individual')
    setRsvpListId(editMessageData.rsvpListId ?? null)
    // Convert scheduledAt UTC back to local datetime-local format
    if (editMessageData.scheduledAt) {
      const d = new Date(editMessageData.scheduledAt + (editMessageData.scheduledAt.endsWith('Z') ? '' : 'Z'))
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
      setScheduledAt(local)
      setSendTimeMode('schedule')
    }
    // Derive exclude/include from recipients
    const pendingIds = editMessageData.recipients.filter((r) => r.status === 'pending').map((r) => r.personId)
    const skippedIds = editMessageData.recipients.filter((r) => r.status === 'skipped').map((r) => r.personId)
    if (editMessageData.groupIds.length > 0) {
      setExcludeIds(new Set(skippedIds))
    } else {
      setSelectedIndividualIds(new Set(pendingIds))
    }
    // Restore template state
    if (editMessageData.templateState) {
      try {
        const ts = JSON.parse(editMessageData.templateState) as {
          templateId: number
          customVarValues: Record<string, string>
          dateValues: Record<string, string>
          dateFormats: Record<string, string>
        }
        setSelectedTemplateId(String(ts.templateId))
        setCustomVarValues(ts.customVarValues || {})
        setDateFormats(ts.dateFormats || {})
        const parsedDates: Record<string, Date | undefined> = {}
        for (const [key, iso] of Object.entries(ts.dateValues || {})) {
          if (iso) parsedDates[key] = new Date(iso)
        }
        setDateValues(parsedDates)
        // Derive activeTemplateVars from the template
        const template = templatesList?.find((t) => t.id === ts.templateId)
        if (template?.customVariables) {
          try {
            setActiveTemplateVars(JSON.parse(template.customVariables))
          } catch {
            /* ignore */
          }
        }
      } catch {
        /* ignore */
      }
    } else {
      setSelectedTemplateId('')
      setActiveTemplateVars([])
      setCustomVarValues({})
      setDateValues({})
      setDateFormats({})
    }
  }

  const isEditMode = !!editMessageId

  const {data: groups} = useQuery(groupsQueries.list())
  const groupDetailQueries = useQueries({
    queries: selectedGroupIds.map((id) => ({...groupsQueries.detail(id), enabled: recipientMode === 'group'})),
  })
  const selectedGroupDetails = useMemo(
    () => groupDetailQueries.map((q) => q.data).filter((g): g is NonNullable<typeof g> => !!g),
    [groupDetailQueries],
  )
  // Deduped union of members across all selected groups (a person in two groups appears once).
  const unionedMembers = useMemo(() => {
    const seen = new Set<number>()
    const out: NonNullable<(typeof selectedGroupDetails)[number]>['members'] = []
    for (const g of selectedGroupDetails) {
      for (const m of g.members) {
        if (seen.has(m.id)) continue
        seen.add(m.id)
        out.push(m)
      }
    }
    return out
  }, [selectedGroupDetails])
  const {data: allPeople} = useQuery(peopleQueries.list({limit: 1000}))
  const {data: globalVariables} = useQuery(globalVariablesQueries.list())

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplateId(templateId)
    if (!templateId || templateId === 'none') {
      setActiveTemplateVars([])
      setCustomVarValues({})
      setDateValues({})
      setDateFormats({})
      return
    }
    const template = templatesList?.find((t) => String(t.id) === templateId)
    if (!template) return
    setContent(template.content)
    let vars: TemplateVariable[] = []
    if (template.customVariables) {
      try {
        vars = JSON.parse(template.customVariables)
      } catch {
        /* ignore */
      }
    }
    setActiveTemplateVars(vars)
    setCustomVarValues({})
    setDateValues({})
    const defaultFormats: Record<string, string> = {}
    for (const v of vars) {
      if (v.type === 'date') {
        defaultFormats[v.name] = 'MMMM d, yyyy'
      }
    }
    setDateFormats(defaultFormats)
  }

  // --- Prayer Request ----------------------------------------------------
  // The one-press shortcut: compose opened with the configured group and template already
  // chosen, cursor on the first numbered line. Fully editable from there, and nothing about
  // the sent message records that it started here. See plans/prayer-request.md.
  // A render-time init rather than a useState initializer, because the settings that say
  // which group and template arrive a beat after mount.
  const [prayerPrefilled, setPrayerPrefilled] = useState(false)
  const [prayerFocusPending, setPrayerFocusPending] = useState(false)
  if (isPrayerRequest && !prayerPrefilled && templatesList && prayerRequest.loaded) {
    setPrayerPrefilled(true)
    // An unconfigured (or since-deleted) group or template leaves a plain compose. The
    // shortcut is hidden in that state, so this is only reachable by URL.
    if (prayerRequest.groupId && prayerRequest.templateId) {
      setRecipientMode('group')
      setSelectedGroupIds([prayerRequest.groupId])
      handleTemplateSelect(String(prayerRequest.templateId))
      setPrayerFocusPending(true)
    }
  }

  // Caret after the template's last "1. ", so the first need can be typed straight away.
  // Only on a fresh prefill — a restored buffer keeps the caret at the end.
  useEffect(() => {
    if (!prayerFocusPending) return
    const el = textareaRef.current
    if (!el) return
    setPrayerFocusPending(false)
    const marker = el.value.lastIndexOf('1. ')
    const pos = marker >= 0 ? marker + '1. '.length : el.value.length
    el.focus()
    el.setSelectionRange(pos, pos)
  }, [prayerFocusPending, content])

  const groupMemberIds = useMemo(() => new Set(unionedMembers.map((m) => m.id)), [unionedMembers])
  const hasSelectedGroups = recipientMode === 'group' && selectedGroupIds.length > 0

  const recipients = useMemo(() => {
    if (hasSelectedGroups) {
      const groupRecipients = unionedMembers.filter((m) => !excludeIds.has(m.id))
      if (selectedIndividualIds.size > 0 && allPeople) {
        const extras = allPeople.data.filter((p) => selectedIndividualIds.has(p.id) && !groupMemberIds.has(p.id))
        return [...groupRecipients, ...extras]
      }
      return groupRecipients
    }
    if (recipientMode === 'individual' && allPeople) {
      return allPeople.data.filter((p) => selectedIndividualIds.has(p.id))
    }
    return []
  }, [hasSelectedGroups, recipientMode, unionedMembers, allPeople, excludeIds, selectedIndividualIds, groupMemberIds])

  const allRecipientIds = useMemo(() => {
    if (hasSelectedGroups) {
      const ids = unionedMembers.map((m) => m.id)
      for (const id of selectedIndividualIds) {
        if (!groupMemberIds.has(id)) ids.push(id)
      }
      return ids
    }
    return [...selectedIndividualIds]
  }, [hasSelectedGroups, unionedMembers, selectedIndividualIds, groupMemberIds])

  const excludeResults = useMemo(() => {
    if (!hasSelectedGroups) return []
    const q = debouncedExcludeSearch?.toLowerCase()
    return unionedMembers.filter((m) => {
      if (excludeIds.has(m.id)) return false
      if (!q) return true
      const name = formatFullName(m, '').toLowerCase()
      const phone = (m.phoneDisplay || m.phoneNumber || '').toLowerCase()
      return name.includes(q) || phone.includes(q)
    })
  }, [debouncedExcludeSearch, hasSelectedGroups, unionedMembers, excludeIds])

  const handleExcludeKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!excludeResults.length) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setExcludeHighlight((i) => Math.min(i + 1, excludeResults.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setExcludeHighlight((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Enter' && excludeHighlight >= 0 && excludeHighlight < excludeResults.length) {
        e.preventDefault()
        setExcludeIds((prev) => new Set([...prev, excludeResults[excludeHighlight].id]))
        setExcludeSearch('')
        setExcludeHighlight(-1)
        excludeSearchRef.current?.focus()
      }
    },
    [excludeResults, excludeHighlight, setExcludeHighlight, setExcludeIds, setExcludeSearch],
  )

  const individualResults = useMemo(() => {
    if (!allPeople) return []
    const q = debouncedIndividualSearch?.toLowerCase()
    return allPeople.data.filter((p) => {
      if (!p.phoneNumber) return false
      if (selectedIndividualIds.has(p.id)) return false
      if (recipientMode === 'group' && groupMemberIds.has(p.id)) return false
      if (!q) return true
      const name = formatFullName(p, '').toLowerCase()
      const phone = (p.phoneDisplay || p.phoneNumber || '').toLowerCase()
      return name.includes(q) || phone.includes(q)
    })
  }, [debouncedIndividualSearch, allPeople, selectedIndividualIds, recipientMode, groupMemberIds])

  const handleIndividualKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!individualResults.length) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setIndividualHighlight((i) => Math.min(i + 1, individualResults.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setIndividualHighlight((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Enter' && individualHighlight >= 0 && individualHighlight < individualResults.length) {
        e.preventDefault()
        setSelectedIndividualIds((prev) => new Set([...prev, individualResults[individualHighlight].id]))
        setIndividualSearch('')
        setIndividualHighlight(-1)
        individualSearchRef.current?.focus()
      }
    },
    [individualResults, individualHighlight, setIndividualHighlight, setSelectedIndividualIds, setIndividualSearch],
  )

  // Auto-resolved values from the attached RSVP list. eventDate/eventTime get
  // friendlier formatting for SMS. {{rsvpLink}} is resolved per-recipient on the server.
  const rsvpContextVarValues = useMemo<Record<string, string>>(() => {
    if (!rsvpContext) return {}
    const out: Record<string, string> = {}
    out.eventTitle = rsvpContext.eventTitle
    if (rsvpContext.eventDate) {
      const [y, m, d] = rsvpContext.eventDate.split('-').map(Number)
      if (y && m && d) {
        out.eventDate = format(new Date(y, m - 1, d), rsvpDateFormat)
      } else {
        out.eventDate = rsvpContext.eventDate
      }
    } else {
      out.eventDate = ''
    }
    const formatTime = (hhmm: string): string => {
      const [hh, mm] = hhmm.split(':').map(Number)
      if (Number.isFinite(hh) && Number.isFinite(mm)) {
        const dt = new Date()
        dt.setHours(hh, mm, 0, 0)
        return format(dt, rsvpTimeFormat)
      }
      return hhmm
    }
    out.eventTime = rsvpContext.eventTime ? formatTime(rsvpContext.eventTime) : ''
    out.eventStartTime = out.eventTime
    out.eventEndTime = rsvpContext.eventEndTime ? formatTime(rsvpContext.eventEndTime) : ''
    return out
  }, [rsvpContext, rsvpDateFormat, rsvpTimeFormat])

  // Build resolved custom var values for preview and send
  const resolvedCustomVarValues = useMemo(() => {
    const resolved: Record<string, string> = {...customVarValues, ...rsvpContextVarValues}
    for (const v of activeTemplateVars) {
      if (v.type === 'date') {
        const date = dateValues[v.name]
        const fmt = dateFormats[v.name] || 'MMMM d, yyyy'
        if (date) {
          resolved[v.name] = format(date, fmt)
        }
      }
    }
    return resolved
  }, [customVarValues, rsvpContextVarValues, dateValues, dateFormats, activeTemplateVars])

  // Build preview values (with placeholders for empty vars)
  const previewCustomVarValues = useMemo(() => {
    // Start with global variable values
    const preview: Record<string, string> = {}
    if (globalVariables) {
      for (const g of globalVariables) {
        preview[g.name] = g.value
      }
    }
    // RSVP-context values populate the named variables
    Object.assign(preview, rsvpContextVarValues)
    // Custom vars override globals
    for (const v of activeTemplateVars) {
      if (v.type === 'text') {
        preview[v.name] = customVarValues[v.name] || `[${v.name}]`
      } else if (v.type === 'date') {
        const date = dateValues[v.name]
        const fmt = dateFormats[v.name] || 'MMMM d, yyyy'
        preview[v.name] = date ? format(date, fmt) : `[${v.name}]`
      }
    }
    // {{rsvpLink}} preview uses the first entry's token (server substitutes per-recipient at send).
    if (rsvpContext?.firstEntryPublicToken && rsvpContext.rsvpPublicUrlBase) {
      preview.rsvpLink = `${rsvpContext.rsvpPublicUrlBase}/r/${rsvpContext.firstEntryPublicToken}`
    } else if (rsvpContext) {
      preview.rsvpLink = '[rsvpLink]'
    }
    return preview
  }, [customVarValues, rsvpContextVarValues, dateValues, dateFormats, activeTemplateVars, globalVariables, rsvpContext])

  const previewPerson = recipients[0]
  const renderedPreview = previewPerson
    ? renderTemplate(content, previewPerson, previewCustomVarValues)
    : renderTemplate(content, {firstName: null, lastName: null}, previewCustomVarValues)

  const charCount = content.length

  const buildTemplateState = (): string | undefined => {
    if (!selectedTemplateId || selectedTemplateId === 'none') return undefined
    const dateIsoValues: Record<string, string> = {}
    for (const [key, date] of Object.entries(dateValues)) {
      if (date) dateIsoValues[key] = date.toISOString()
    }
    return JSON.stringify({
      templateId: Number(selectedTemplateId),
      customVarValues,
      dateValues: dateIsoValues,
      dateFormats,
    })
  }

  const getDraftFormData = () => {
    let templateState: string | null = null
    if (selectedTemplateId && selectedTemplateId !== 'none') {
      const dateIsoValues: Record<string, string> = {}
      for (const [key, date] of Object.entries(dateValues)) {
        if (date) dateIsoValues[key] = date.toISOString()
      }
      templateState = JSON.stringify({
        templateId: Number(selectedTemplateId),
        customVarValues,
        dateValues: dateIsoValues,
        dateFormats,
      })
    }
    return {
      content,
      recipientMode,
      groupIds: recipientMode === 'group' ? selectedGroupIds : [],
      selectedIndividualIds: selectedIndividualIds.size > 0 ? JSON.stringify([...selectedIndividualIds]) : null,
      excludeIds: excludeIds.size > 0 ? JSON.stringify([...excludeIds]) : null,
      batchSize,
      batchDelayMs,
      scheduledAt: scheduledAt || null,
      templateState,
      rsvpListId,
    }
  }

  // --- Unsent Message (autosave/restore) ---------------------------------
  // A device-local recovery buffer, NOT a Draft. See docs/adr/0035-unsent-message-device-local.md.
  type ComposeSnapshot = ReturnType<typeof getDraftFormData>

  const composeKey = unsentKey({draftId: currentDraftId, editMessageId, prayerRequest: isPrayerRequest})
  // Not ready until the server copy has populated the form, or there is no server copy.
  const composeReady =
    !!templatesList &&
    (!currentDraftId || loadedDraftId === currentDraftId) &&
    (!editMessageId || loadedEditMessageId === Number(editMessageId)) &&
    // A Prayer Request's prefill is a server copy too: restoring over a form that has not
    // been prefilled yet would capture a baseline missing the group and template.
    (!isPrayerRequest || prayerPrefilled)

  const applySnapshot = (d: ComposeSnapshot) => {
    setContent(d.content || '')
    setRecipientMode(d.recipientMode)
    setSelectedGroupIds(d.groupIds ?? [])
    setScheduledAt(d.scheduledAt || '')
    setSendTimeMode(d.scheduledAt ? 'schedule' : 'now')
    setRsvpListId(d.rsvpListId ?? null)
    setExcludeIds(new Set(parseIdList(d.excludeIds)))
    setSelectedIndividualIds(new Set(parseIdList(d.selectedIndividualIds)))
    if (d.templateState) {
      try {
        const ts = JSON.parse(d.templateState) as {
          templateId: number
          customVarValues: Record<string, string>
          dateValues: Record<string, string>
          dateFormats: Record<string, string>
        }
        setSelectedTemplateId(String(ts.templateId))
        setCustomVarValues(ts.customVarValues || {})
        setDateFormats(ts.dateFormats || {})
        const parsedDates: Record<string, Date | undefined> = {}
        for (const [key, iso] of Object.entries(ts.dateValues || {})) {
          if (iso) parsedDates[key] = new Date(iso)
        }
        setDateValues(parsedDates)
        const template = templatesList?.find((t) => t.id === ts.templateId)
        if (template?.customVariables) {
          try {
            setActiveTemplateVars(JSON.parse(template.customVariables))
          } catch {
            /* ignore */
          }
        }
      } catch {
        /* ignore */
      }
    } else {
      setSelectedTemplateId('')
      setActiveTemplateVars([])
      setCustomVarValues({})
      setDateValues({})
      setDateFormats({})
    }
  }

  const composeSnapshot = getDraftFormData()
  const [unsentBaseline, setUnsentBaseline] = useState<string | null>(null)
  const [unsentInitFor, setUnsentInitFor] = useState<string | null>(null)
  const [restoredAt, setRestoredAt] = useState<number | null>(null)

  // Render-time restore, the same pattern the draft/message population above uses. It has
  // to run after those have populated the form, or a buffer applied on mount would be
  // silently overwritten by the server copy a beat later.
  if (composeReady && unsentInitFor !== composeKey) {
    setUnsentInitFor(composeKey)
    const serialized = JSON.stringify(composeSnapshot)
    setUnsentBaseline(serialized)
    const stored = readUnsent<ComposeSnapshot>(composeKey)
    if (stored && JSON.stringify(stored.data) !== serialized) {
      applySnapshot(stored.data)
      setRestoredAt(stored.savedAt)
    } else {
      if (stored) clearUnsent(composeKey)
      if (restoredAt !== null) setRestoredAt(null)
    }
  }

  useUnsentAutosave<ComposeSnapshot>({
    key: composeKey,
    snapshot: composeSnapshot,
    baseline: unsentBaseline,
    enabled: composeReady,
  })

  /** Retires the buffer without touching the form — for a successful send or explicit save. */
  const retire = () => {
    clearUnsent(composeKey)
    setUnsentBaseline(JSON.stringify(getDraftFormData()))
    setRestoredAt(null)
  }

  // Discard blanks the form AND detaches from whatever it was editing. Leaving the
  // draftId bound to an empty form would let the next "Save Draft" wipe the saved draft.
  const discardUnsent = () => {
    clearUnsent(composeKey)
    setUnsentBaseline(null)
    setUnsentInitFor(null)
    setRestoredAt(null)
    setContent('')
    setRecipientMode('group')
    setSelectedGroupIds([])
    setSelectedIndividualIds(new Set())
    setExcludeIds(new Set())
    setScheduledAt('')
    setSendTimeMode('now')
    setRsvpListId(null)
    setSelectedTemplateId('')
    setActiveTemplateVars([])
    setCustomVarValues({})
    setDateValues({})
    setDateFormats({})
    setMessageTab('edit')
    setCurrentDraftId(null)
    setLoadedDraftId(null)
    setLoadedEditMessageId(null)
    if (isPrayerRequest) {
      // Discarding inside a Prayer Request starts a fresh one — you pressed the shortcut,
      // so the context survives what you threw away. The prefill re-runs on the next render.
      setPrayerPrefilled(false)
      navigate({search: {prayerRequest: 1}, replace: true})
      return
    }
    navigate({search: {}, replace: true})
  }

  const sendMutation = useMutation({
    mutationFn: () => {
      const cvv = Object.keys(resolvedCustomVarValues).length > 0 ? resolvedCustomVarValues : undefined
      const payload = {
        content,
        recipientIds: allRecipientIds,
        excludeIds: [...excludeIds],
        groupIds: recipientMode === 'group' ? selectedGroupIds : [],
        batchSize,
        batchDelayMs,
        customVarValues: cvv,
        scheduledAt: scheduledAt || undefined,
        templateState: buildTemplateState(),
        rsvpListId,
      }
      if (isEditMode) {
        return updateMessage(Number(editMessageId), payload)
      }
      return sendMessage(payload)
    },
    onSuccess: async (data) => {
      retire()
      if (isEditMode) {
        queryClient.invalidateQueries({queryKey: queryKeys.messages()})
        queryClient.invalidateQueries({queryKey: queryKeys.message(editMessageId!)})
        if (data.scheduled) {
          toast.success('Message updated')
          navigate({to: '/messages', search: {tab: 'scheduled'}})
        } else {
          toast.success('Message updated and sending')
          navigate({to: '/messages/$id', params: {id: String(data.messageId)}})
        }
        return
      }
      // Auto-delete draft after successful send
      if (currentDraftId) {
        try {
          await deleteDrafts([currentDraftId])
          queryClient.invalidateQueries({queryKey: queryKeys.drafts()})
        } catch {
          /* ignore */
        }
      }
      await queryClient.resetQueries({queryKey: queryKeys.messages()})
      if (data.scheduled) {
        toast.success('Message scheduled')
        navigate({to: '/messages', search: {tab: 'scheduled'}})
        return
      }
      toast.success('Message sending')
      navigate({to: '/messages/$id', params: {id: String(data.messageId)}})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saveDraftMutation = useMutation({
    mutationFn: async () => {
      const data = getDraftFormData()
      if (currentDraftId) {
        return updateDraft(currentDraftId, data)
      }
      return createDraft(data)
    },
    onSuccess: (draft) => {
      retire()
      if (!currentDraftId) {
        setCurrentDraftId(draft.id)
        navigate({search: {draftId: draft.id}, replace: true})
      }
      queryClient.invalidateQueries({queryKey: queryKeys.drafts()})
      queryClient.setQueryData(queryKeys.draft(draft.id), (old: Draft | undefined) =>
        old ? {...old, ...draft} : draft,
      )
      toast.success('Draft saved')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const handleSend = async () => {
    if (!content.trim()) {
      toast.error('Message content is required')
      return
    }
    if (recipients.length === 0) {
      toast.error('No recipients selected')
      return
    }
    // Pre-send: warn if {{rsvpLink}} is in body but some recipients are not on the attached list.
    if (rsvpListId && content.includes('{{rsvpLink}}') && allRecipientIds.length > 0) {
      try {
        const {missingPersonIds} = await checkMissingRsvpEntries(rsvpListId, allRecipientIds)
        if (missingPersonIds.length > 0) {
          setMissingRsvpDialog({open: true, missingPersonIds})
          return
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to check RSVP recipients')
        return
      }
    }
    setSendConfirmOpen(true)
  }

  return (
    <div className="p-4 md:p-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="icon" onClick={() => router.history.back()}>
          <X className="h-4 w-4" />
        </Button>
        <h2 className="text-xl font-semibold">
          {isEditMode ? 'Edit Scheduled Message' : isPrayerRequest ? 'Prayer Request' : 'Compose Message'}
        </h2>
      </div>

      {/* Two-column layout: form + phone preview */}
      <div className="flex gap-8">
        {/* Left: Form */}
        <div className="flex-1 min-w-0 space-y-4 max-w-3xl">
          {/* Restored Unsent Message. Persistent, not a toast: a toast evaporates before
              you can act on it, leaving no way to clear the buffer later. */}
          {restoredAt !== null && (
            <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
              <RotateCcw className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                Restored unsaved changes from {format(new Date(restoredAt), 'EEE h:mm a')}
              </span>
              <Button variant="ghost" size="sm" className="shrink-0" onClick={discardUnsent}>
                {currentDraftId || isEditMode ? 'Discard' : 'Clear'}
              </Button>
            </div>
          )}

          {/* === TO Section === */}
          <Card>
            <CardHeader>
              <CardTitle>To</CardTitle>
              <p className="text-sm text-muted-foreground">
                {recipients.length > 0
                  ? `This message will be sent to ${recipients.length} contact${recipients.length !== 1 ? 's' : ''}.`
                  : 'Select recipients for this message.'}
              </p>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Select value={recipientMode} onValueChange={(v) => setRecipientMode(v as 'group' | 'individual')}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="group">Send to Group</SelectItem>
                      <SelectItem value="individual">Select Individuals</SelectItem>
                    </SelectContent>
                  </Select>
                  {recipientMode === 'group' && (
                    <MultiSelect
                      value={selectedGroupIds.map(String)}
                      onValueChange={(vals) => setSelectedGroupIds(vals.map(Number))}
                      options={groups?.map((g) => ({value: String(g.id), label: `${g.name} (${g.memberCount})`})) || []}
                      placeholder="Choose groups..."
                      allLabel="All groups"
                      className="w-full"
                    />
                  )}
                </div>

                {/* Add individuals search */}
                {allPeople && (
                  <VariableDropdown
                    label={recipientMode === 'group' ? 'Add people outside this group' : 'Add people'}
                    count={selectedIndividualIds.size}
                  >
                    <div className="space-y-2">
                      <SearchInput
                        ref={individualSearchRef}
                        placeholder="Search people to add..."
                        value={individualSearch}
                        onChange={(v) => {
                          setIndividualSearch(v)
                          setIndividualHighlight(-1)
                        }}
                        onKeyDown={handleIndividualKeyDown}
                        hideShortcut
                      />
                      <div className="rounded-xl overflow-hidden bg-popover/70 backdrop-blur-2xl backdrop-saturate-150 shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10">
                        <div className="max-h-48 overflow-auto p-1.5">
                          {individualResults.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-3">
                              {debouncedIndividualSearch ? 'No matching people found' : 'All people selected'}
                            </p>
                          ) : (
                            individualResults.map((p, i) => (
                              <button
                                key={p.id}
                                ref={
                                  i === individualHighlight ? (el) => el?.scrollIntoView({block: 'nearest'}) : undefined
                                }
                                type="button"
                                className={cn(
                                  'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg cursor-pointer text-sm font-medium text-left',
                                  i === individualHighlight ? 'bg-foreground/10' : 'hover:bg-foreground/10',
                                )}
                                onClick={() => {
                                  setSelectedIndividualIds((prev) => new Set([...prev, p.id]))
                                  setIndividualSearch('')
                                  setIndividualHighlight(-1)
                                  individualSearchRef.current?.focus()
                                }}
                              >
                                <span>{formatFullName(p, '') || <em className="opacity-50">Unnamed</em>}</span>
                                <span className="text-muted-foreground ml-auto">{p.phoneDisplay}</span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                      {selectedIndividualIds.size > 0 && allPeople && (
                        <div className="flex flex-wrap gap-1.5">
                          {allPeople.data
                            .filter(
                              (p) =>
                                selectedIndividualIds.has(p.id) &&
                                (recipientMode === 'individual' || !groupMemberIds.has(p.id)),
                            )
                            .map((p) => (
                              <Badge
                                key={p.id}
                                className="gap-1 cursor-pointer bg-teal-100 text-teal-800 hover:bg-teal-200 dark:bg-teal-900 dark:text-teal-200 dark:hover:bg-teal-800 border-0"
                                onClick={() => toggleIndividual(p.id)}
                              >
                                {formatFullName(p)}
                                {p.phoneDisplay && (
                                  <span className="text-teal-600 dark:text-teal-400">- {p.phoneDisplay}</span>
                                )}
                                <X className="h-3 w-3 ml-0.5" />
                              </Badge>
                            ))}
                        </div>
                      )}
                    </div>
                  </VariableDropdown>
                )}

                {/* Recipient tags */}
                <div className="flex flex-wrap gap-1.5">
                  {hasSelectedGroups &&
                    selectedGroupDetails.map((g) => (
                      <Badge
                        key={g.id}
                        className="bg-teal-100 text-teal-800 hover:bg-teal-200 dark:bg-teal-900 dark:text-teal-200 dark:hover:bg-teal-800 border-0"
                      >
                        <Users className="h-3 w-3 mr-1" />
                        {g.name} ({g.members.filter((m) => !excludeIds.has(m.id)).length})
                      </Badge>
                    ))}
                  {excludeIds.size > 0 && (
                    <Badge variant="outline" className="text-muted-foreground">
                      {excludeIds.size} excluded
                    </Badge>
                  )}
                </div>

                {/* Exclusion list for group mode */}
                {hasSelectedGroups && unionedMembers.length > 0 && (
                  <VariableDropdown label="Exclude from send" count={excludeIds.size}>
                    <div className="space-y-2">
                      <SearchInput
                        ref={excludeSearchRef}
                        placeholder="Search members to exclude..."
                        value={excludeSearch}
                        onChange={(v) => {
                          setExcludeSearch(v)
                          setExcludeHighlight(-1)
                        }}
                        onKeyDown={handleExcludeKeyDown}
                        hideShortcut
                      />
                      <div className="rounded-xl overflow-hidden bg-popover/70 backdrop-blur-2xl backdrop-saturate-150 shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10">
                        <div className="max-h-48 overflow-auto p-1.5">
                          {excludeResults.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-3">
                              {debouncedExcludeSearch ? 'No matching members found' : 'All members excluded'}
                            </p>
                          ) : (
                            excludeResults.map((m, i) => (
                              <button
                                key={m.id}
                                ref={
                                  i === excludeHighlight ? (el) => el?.scrollIntoView({block: 'nearest'}) : undefined
                                }
                                type="button"
                                className={cn(
                                  'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg cursor-pointer text-sm font-medium text-left',
                                  i === excludeHighlight ? 'bg-foreground/10' : 'hover:bg-foreground/10',
                                )}
                                onClick={() => {
                                  setExcludeIds((prev) => new Set([...prev, m.id]))
                                  setExcludeSearch('')
                                  setExcludeHighlight(-1)
                                  excludeSearchRef.current?.focus()
                                }}
                              >
                                <span>{formatFullName(m, '') || <em className="opacity-50">Unnamed</em>}</span>
                                <span className="text-muted-foreground ml-auto">{m.phoneDisplay}</span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                      {excludeIds.size > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {unionedMembers
                            .filter((m) => excludeIds.has(m.id))
                            .map((m) => (
                              <Badge
                                key={m.id}
                                className="gap-1 cursor-pointer bg-red-100 text-red-800 hover:bg-red-200 dark:bg-red-900 dark:text-red-200 dark:hover:bg-red-800 border-0"
                                onClick={() => toggleExclude(m.id)}
                              >
                                {formatFullName(m)}
                                <X className="h-3 w-3 ml-0.5" />
                              </Badge>
                            ))}
                        </div>
                      )}
                    </div>
                  </VariableDropdown>
                )}
              </div>
            </CardContent>
          </Card>

          {/* === RSVP CONTEXT BANNER === */}
          {rsvpContext && (
            <div className="flex items-center justify-between rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <Badge variant="secondary" className="shrink-0">
                  RSVP
                </Badge>
                <span className="truncate">
                  Sending for: <span className="font-medium">{rsvpContext.eventTitle}</span>
                  {rsvpContextVarValues.eventDate && (
                    <span className="text-muted-foreground"> ({rsvpContextVarValues.eventDate})</span>
                  )}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRsvpListId(null)}
                aria-label="Detach RSVP list"
                className="shrink-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* === MESSAGE Section === */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>Message</CardTitle>
                  <p className="text-sm text-muted-foreground">Compose your message content.</p>
                </div>
                <div className="flex lg:hidden bg-muted rounded-full p-1 shrink-0">
                  <button
                    type="button"
                    className={cn(
                      'px-3 py-1 text-sm font-medium rounded-full transition-colors',
                      messageTab === 'edit' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
                    )}
                    onClick={() => setMessageTab('edit')}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={cn(
                      'px-3 py-1 text-sm font-medium rounded-full transition-colors',
                      messageTab === 'preview' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
                    )}
                    onClick={() => setMessageTab('preview')}
                  >
                    Preview
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Mobile preview */}
              {messageTab === 'preview' && (
                <div className="lg:hidden space-y-3">
                  <div className="text-sm text-muted-foreground">
                    Previewing for:{' '}
                    <span className="font-medium text-foreground">
                      {previewPerson ? formatFullName(previewPerson, 'First recipient') : 'Recipient'}
                    </span>
                  </div>
                  {content ? (
                    <div className="rounded-2xl bg-muted/30 p-4">
                      <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-muted px-4 py-3">
                          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{renderedPreview}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-32 rounded-2xl bg-muted/30 text-sm text-muted-foreground">
                      Write a message to see a preview
                    </div>
                  )}
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>{charCount} characters</span>
                    {charCount > 160 && (
                      <span className="text-orange-500">{Math.ceil(charCount / 160)} SMS segments</span>
                    )}
                  </div>
                </div>
              )}

              {/* Edit content: always visible on desktop, hidden on mobile when preview tab active */}
              <div className={cn(messageTab === 'preview' && 'hidden lg:block')}>
                {/* Template selector */}
                {templatesList && templatesList.length > 0 && (
                  <div className="mb-3">
                    <SearchableSelect
                      value={selectedTemplateId}
                      onValueChange={handleTemplateSelect}
                      options={[
                        {value: 'none', label: 'No template'},
                        ...[...templatesList]
                          .sort((a, b) => a.name.localeCompare(b.name))
                          .map((t) => ({
                            value: String(t.id),
                            label: t.name,
                          })),
                      ]}
                      placeholder="Choose a template..."
                      className="w-full"
                    />
                  </div>
                )}

                <Textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={8}
                  placeholder="Type your message here. Use template variables for personalization..."
                  className="min-h-48 md:min-h-0 mb-2"
                />

                <div className="flex items-center justify-between text-sm text-muted-foreground mb-3">
                  <span>{charCount} characters</span>
                  {charCount > 160 && (
                    <span className="text-orange-500">{Math.ceil(charCount / 160)} SMS segments</span>
                  )}
                </div>

                {/* Variable insertion */}
                <div className="space-y-2">
                  <VariableDropdown label="Person Variables">
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{firstName}}')}>
                        {'{{firstName}}'}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{lastName}}')}>
                        {'{{lastName}}'}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{fullName}}')}>
                        {'{{fullName}}'}
                      </Button>
                    </div>
                  </VariableDropdown>
                  {rsvpContext && (
                    <VariableDropdown label="RSVP Variables" defaultOpen>
                      <div className="flex flex-wrap gap-2 mt-2">
                        <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{rsvpLink}}')}>
                          {'{{rsvpLink}}'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{eventTitle}}')}>
                          {'{{eventTitle}}'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{eventDate}}')}>
                          {'{{eventDate}}'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{eventStartTime}}')}>
                          {'{{eventStartTime}}'}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => insertAtCursor('{{eventEndTime}}')}>
                          {'{{eventEndTime}}'}
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Date format</label>
                          <Select value={rsvpDateFormat} onValueChange={setRsvpDateFormat}>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(() => {
                                const sample = rsvpContext.eventDate
                                  ? (() => {
                                      const [y, m, d] = rsvpContext.eventDate.split('-').map(Number)
                                      return y && m && d ? new Date(y, m - 1, d) : new Date()
                                    })()
                                  : new Date()
                                return getDateFormatOptions(sample).map((opt) => (
                                  <SelectItem key={opt.format} value={opt.format}>
                                    {opt.label}
                                  </SelectItem>
                                ))
                              })()}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Time format</label>
                          <Select value={rsvpTimeFormat} onValueChange={setRsvpTimeFormat}>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {getTimeFormatOptions().map((opt) => (
                                <SelectItem key={opt.format} value={opt.format}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
                        {'{{rsvpLink}}'} resolves per-recipient at send time. Event variables resolve to{' '}
                        <span className="font-medium">{rsvpContext.eventTitle}</span>
                        {rsvpContextVarValues.eventDate ? ` · ${rsvpContextVarValues.eventDate}` : ''}
                        {rsvpContextVarValues.eventStartTime ? ` ${rsvpContextVarValues.eventStartTime}` : ''}
                        {rsvpContextVarValues.eventEndTime ? ` – ${rsvpContextVarValues.eventEndTime}` : ''}.
                      </p>
                    </VariableDropdown>
                  )}
                  {activeTemplateVars.length > 0 && (
                    <VariableDropdown label="Template Variables" count={activeTemplateVars.length} defaultOpen>
                      <div className="space-y-3 mt-2">
                        <div className="flex flex-wrap gap-2">
                          <span className="text-xs text-muted-foreground self-center mr-1">Insert:</span>
                          {activeTemplateVars.map((v) => (
                            <Button
                              key={v.name}
                              variant="outline"
                              size="sm"
                              onClick={() => insertAtCursor(`{{${v.name}}}`)}
                            >
                              {v.type === 'date' ? (
                                <CalendarIcon className="h-3 w-3 mr-1" />
                              ) : (
                                <Type className="h-3 w-3 mr-1" />
                              )}
                              {`{{${v.name}}}`}
                            </Button>
                          ))}
                        </div>
                        <Separator />
                        <div className="grid gap-3">
                          {activeTemplateVars.map((v) => (
                            <div key={v.name} className="space-y-1">
                              <label className="text-sm font-medium flex items-center gap-1.5">
                                {v.type === 'date' ? (
                                  <CalendarIcon className="h-3.5 w-3.5" />
                                ) : (
                                  <Type className="h-3.5 w-3.5" />
                                )}
                                {v.name}
                              </label>
                              {v.type === 'text' ? (
                                <Input
                                  value={customVarValues[v.name] || ''}
                                  onChange={(e) => setCustomVarValues((prev) => ({...prev, [v.name]: e.target.value}))}
                                  placeholder={`Enter ${v.name}...`}
                                />
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <button
                                        type="button"
                                        className={cn(
                                          'flex w-full items-center gap-1.5 rounded-3xl border border-transparent bg-input/50 px-3 py-2 text-sm whitespace-nowrap transition-[color,box-shadow,background-color] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 h-9 cursor-pointer',
                                          !dateValues[v.name] && 'text-muted-foreground',
                                        )}
                                      >
                                        <CalendarIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                                        {dateValues[v.name]
                                          ? format(dateValues[v.name]!, dateFormats[v.name] || 'MMMM d, yyyy')
                                          : 'Pick a date'}
                                      </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                      <Calendar
                                        mode="single"
                                        defaultMonth={dateValues[v.name]}
                                        selected={dateValues[v.name]}
                                        onSelect={(date) =>
                                          setDateValues((prev) => ({...prev, [v.name]: date ?? undefined}))
                                        }
                                      />
                                    </PopoverContent>
                                  </Popover>
                                  <Select
                                    value={dateFormats[v.name] || 'MMMM d, yyyy'}
                                    onValueChange={(fmt) => setDateFormats((prev) => ({...prev, [v.name]: fmt}))}
                                  >
                                    <SelectTrigger className="w-full">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {getDateFormatOptions(dateValues[v.name] || new Date()).map((opt) => (
                                        <SelectItem key={opt.format} value={opt.format}>
                                          {opt.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </VariableDropdown>
                  )}
                  {globalVariables && globalVariables.length > 0 && (
                    <VariableDropdown label="Global Variables" count={globalVariables.length} defaultOpen>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {globalVariables.map((v) => (
                          <Button
                            key={v.name}
                            variant="outline"
                            size="sm"
                            onClick={() => insertAtCursor(`{{${v.name}}}`)}
                          >
                            <Globe className="h-3 w-3 mr-1" />
                            {`{{${v.name}}}`}
                          </Button>
                        ))}
                      </div>
                    </VariableDropdown>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* === SEND TIME Section === */}
          <Card>
            <CardHeader>
              <CardTitle>Send Time</CardTitle>
              <p className="text-sm text-muted-foreground">When do you want to send your message?</p>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <button
                  type="button"
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-lg border-2 p-4 text-left transition-colors cursor-pointer',
                    sendTimeMode === 'now'
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-card hover:border-muted-foreground/30',
                  )}
                  onClick={() => {
                    setSendTimeMode('now')
                    setScheduledAt('')
                  }}
                >
                  <Zap className={cn('h-5 w-5', sendTimeMode === 'now' ? 'text-primary' : 'text-muted-foreground')} />
                  <span className="font-medium text-sm">Send Now</span>
                  <span className="text-xs text-muted-foreground">Send your message immediately.</span>
                </button>
                <button
                  type="button"
                  className={cn(
                    'flex flex-col items-start gap-1.5 rounded-lg border-2 p-4 text-left transition-colors cursor-pointer',
                    sendTimeMode === 'schedule'
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-card hover:border-muted-foreground/30',
                  )}
                  onClick={() => setSendTimeMode('schedule')}
                >
                  <CalendarIcon
                    className={cn('h-5 w-5', sendTimeMode === 'schedule' ? 'text-primary' : 'text-muted-foreground')}
                  />
                  <span className="font-medium text-sm">Schedule for Later</span>
                  <span className="text-xs text-muted-foreground">Choose a specific date and time.</span>
                </button>
              </div>

              {sendTimeMode === 'schedule' && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label>Send Date and Time</Label>
                    <DateTimePicker value={scheduledAt} onChange={setScheduledAt} />
                    {/* oxlint-disable-next-line react/purity */}
                    {scheduledAt && new Date(scheduledAt).getTime() <= Date.now() && (
                      <p className="text-xs text-destructive">Scheduled time must be in the future</p>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Bottom actions */}
          <div className="py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Sending to <Badge variant="default">{recipients.length}</Badge> of{' '}
                <Badge variant="default">{allRecipientIds.length}</Badge> people
              </p>
              {excludeIds.size > 0 && <p className="text-sm text-muted-foreground">{excludeIds.size} excluded</p>}
            </div>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              {!isEditMode && currentDraftId && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  Delete
                </Button>
              )}
              {!isEditMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => saveDraftMutation.mutate()}
                  disabled={saveDraftMutation.isPending}
                >
                  <Save className="h-4 w-4 mr-1.5" />
                  {saveDraftMutation.isPending ? 'Saving...' : 'Save Draft'}
                </Button>
              )}
              <Button
                size="sm"
                onClick={handleSend}
                disabled={
                  sendMutation.isPending ||
                  recipients.length === 0 ||
                  !content.trim() ||
                  // oxlint-disable-next-line react/purity
                  (sendTimeMode === 'schedule' && !!scheduledAt && new Date(scheduledAt).getTime() <= Date.now())
                }
              >
                <Send className="h-4 w-4 mr-1.5" />
                {sendMutation.isPending
                  ? 'Sending...'
                  : isEditMode
                    ? scheduledAt
                      ? 'Update Schedule'
                      : 'Update & Send'
                    : `${sendTimeMode === 'schedule' && scheduledAt ? 'Schedule' : 'Send'} ${recipients.length} message${recipients.length !== 1 ? 's' : ''}`}
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Phone Preview (desktop only) */}
        <div className="hidden lg:block w-[300px] shrink-0">
          <div className="sticky top-6">
            <div className="text-center mb-3">
              <p className="text-sm font-medium">SMS Preview</p>
              {previewPerson && (
                <p className="text-xs text-muted-foreground">{previewPerson.firstName || 'First recipient'}</p>
              )}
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
                    <Users className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <p className="text-xs font-medium">
                    {previewPerson ? formatFullName(previewPerson, 'Recipient') : 'Recipient'}
                  </p>
                </div>
                {/* Messages area */}
                <div className="min-h-[320px] max-h-[400px] overflow-auto p-3 bg-muted/30">
                  {content ? (
                    <div className="flex justify-start">
                      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-muted px-3 py-2">
                        <p className="text-xs whitespace-pre-wrap break-words leading-relaxed">{renderedPreview}</p>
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

      {/* Confirmation dialogs */}
      <ConfirmDialog
        open={sendConfirmOpen}
        onOpenChange={setSendConfirmOpen}
        title={
          sendTimeMode === 'schedule' && scheduledAt
            ? `Schedule for ${recipients.length} recipient${recipients.length !== 1 ? 's' : ''}?`
            : `Send to ${recipients.length} recipient${recipients.length !== 1 ? 's' : ''}?`
        }
        confirmLabel={sendTimeMode === 'schedule' && scheduledAt ? 'Schedule' : 'Send'}
        loading={sendMutation.isPending}
        onConfirm={() => {
          setSendConfirmOpen(false)
          sendMutation.mutate()
        }}
      >
        <div className="space-y-3 text-sm">
          {hasSelectedGroups && selectedGroupDetails.length > 0 && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">{selectedGroupDetails.length > 1 ? 'Groups' : 'Group'}</span>
              <span className="font-medium">{selectedGroupDetails.map((g) => g.name).join(', ')}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">Recipients</span>
            <span className="font-medium">
              {recipients.length} of {allRecipientIds.length}
            </span>
          </div>
          {excludeIds.size > 0 && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Excluded</span>
              <span className="font-medium">{excludeIds.size}</span>
            </div>
          )}
          {sendTimeMode === 'schedule' && scheduledAt && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Scheduled For</span>
              <span className="font-medium">{format(new Date(scheduledAt), 'PPP p')}</span>
            </div>
          )}
          {charCount > 160 && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Segments</span>
              <span className="font-medium text-orange-500">{Math.ceil(charCount / 160)}</span>
            </div>
          )}
          <Separator />
          <div>
            <span className="text-muted-foreground">Preview</span>
            <p className="mt-1 bg-muted rounded-lg p-3 whitespace-pre-wrap break-words text-sm">
              {renderedPreview || content}
            </p>
          </div>
        </div>
      </ConfirmDialog>
      <Dialog open={missingRsvpDialog.open} onOpenChange={(open) => setMissingRsvpDialog((d) => ({...d, open}))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Some recipients aren&apos;t on this RSVP list</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            <span className="font-medium">{missingRsvpDialog.missingPersonIds.length}</span> of your{' '}
            {allRecipientIds.length} recipients aren&apos;t on this RSVP list, so their <code>{'{{rsvpLink}}'}</code>{' '}
            will be blank.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setMissingRsvpDialog({open: false, missingPersonIds: []})}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                if (!rsvpListId) return
                try {
                  await addRsvpEntries(rsvpListId, missingRsvpDialog.missingPersonIds)
                  queryClient.invalidateQueries({queryKey: queryKeys.rsvpList(rsvpListId)})
                  queryClient.invalidateQueries({queryKey: queryKeys.rsvpLists()})
                  queryClient.invalidateQueries({queryKey: queryKeys.rsvpNonEntries(rsvpListId)})
                  queryClient.invalidateQueries({queryKey: queryKeys.rsvpListContext(rsvpListId)})
                  toast.success(`Added ${missingRsvpDialog.missingPersonIds.length} to the list`)
                  setMissingRsvpDialog({open: false, missingPersonIds: []})
                  setSendConfirmOpen(true)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Failed to add to list')
                }
              }}
            >
              Add them and continue
            </Button>
            <Button
              onClick={() => {
                setMissingRsvpDialog({open: false, missingPersonIds: []})
                setSendConfirmOpen(true)
              }}
            >
              Continue anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete this draft?"
        description="This will permanently delete this draft. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => {
          if (!currentDraftId) return
          deleteDrafts([currentDraftId]).then(() => {
            queryClient.invalidateQueries({queryKey: queryKeys.drafts()})
            toast.success('Draft deleted')
            navigate({to: '/messages', search: {tab: 'drafts'}})
          })
        }}
      />
    </div>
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
    <div className="rounded-3xl bg-input/50 ring-1 ring-foreground/5 dark:ring-foreground/10 overflow-hidden">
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
