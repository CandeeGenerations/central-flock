import {ConfirmDialog} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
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
import {useFormUnsentMessage} from '@/hooks/use-form-unsent-message'
import {usePrayerRequest} from '@/hooks/use-prayer-request'
import {useSetToggle} from '@/hooks/use-set-toggle'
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
import {clearUnsent, unsentKey} from '@/lib/unsent-message'
import {cn} from '@/lib/utils'
import {useSelector} from '@tanstack/react-form'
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

type TemplateStateValue = {
  templateId: number
  customVarValues: Record<string, string>
  dateValues: Record<string, string>
  dateFormats: Record<string, string>
}

function parseTemplateState(raw: string | null | undefined): TemplateStateValue | null {
  if (!raw) return null
  try {
    const ts = JSON.parse(raw) as Partial<TemplateStateValue>
    if (typeof ts.templateId !== 'number') return null
    return {
      templateId: ts.templateId,
      customVarValues: ts.customVarValues || {},
      dateValues: ts.dateValues || {},
      dateFormats: ts.dateFormats || {},
    }
  } catch {
    return null
  }
}

/** Key order kept as the Drafts and the Unsent Message buffer have always stored it. */
function serializeTemplateState(t: TemplateStateValue): string {
  return JSON.stringify({
    templateId: t.templateId,
    customVarValues: t.customVarValues,
    dateValues: t.dateValues,
    dateFormats: t.dateFormats,
  })
}

function idsJson(ids: Iterable<number>): string | null {
  const list = [...ids]
  return list.length > 0 ? JSON.stringify(list) : null
}

function templateVarsOf(customVariables: string | null | undefined): TemplateVariable[] {
  if (!customVariables) return []
  try {
    return JSON.parse(customVariables)
  } catch {
    return []
  }
}

type Updater<T> = T | ((prev: T) => T)
const applyUpdate = <T,>(u: Updater<T>, prev: T): T => (typeof u === 'function' ? (u as (p: T) => T)(prev) : u)

/**
 * The compose form's values (TanStack Form), in the shape a Draft saves and the Unsent Message
 * buffer (ADR 0035) has always stored, so a buffer written before this form still restores.
 */
type ComposeSnapshot = {
  content: string
  recipientMode: 'group' | 'individual'
  groupIds: number[]
  selectedIndividualIds: string | null
  excludeIds: string | null
  batchSize: number
  batchDelayMs: number
  scheduledAt: string | null
  templateState: string | null
  rsvpListId: number | null
  /** A Fill America reminder's Campaign Week, carried from its draft so the send still skips reporters. */
  fillAmericaWeekId: number | null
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

  const initialIndividualIds: number[] = dupState?.selectedIndividualIds?.length
    ? dupState.selectedIndividualIds
    : presetPersonIds.length > 0
      ? presetPersonIds
      : presetRecipientId
        ? [presetRecipientId]
        : []
  // The fields that make up the message live in one TanStack Form; the rest of the page (search
  // boxes, tabs, dialogs) is plain state. The accessors below keep the names the page used before.
  const composeForm = useAppForm({
    defaultValues: {
      content: dupState?.content || '',
      recipientMode:
        presetRecipientId || presetPersonIds.length > 0 || dupState?.selectedIndividualIds?.length
          ? 'individual'
          : 'group',
      groupIds: initialGroupIds,
      selectedIndividualIds: idsJson(initialIndividualIds),
      excludeIds: idsJson(dupState?.excludeIds || []),
      batchSize: BATCH_DEFAULTS.batchSize,
      batchDelayMs: BATCH_DEFAULTS.batchDelayMs,
      scheduledAt: null,
      templateState: null,
      rsvpListId: dupState?.rsvpListId ?? null,
      fillAmericaWeekId: null,
    } as ComposeSnapshot,
  })
  const snap = useSelector(composeForm.store, (s) => s.values)
  const setSnap = useCallback(
    <K extends keyof ComposeSnapshot>(key: K, update: Updater<ComposeSnapshot[K]>) =>
      composeForm.setFieldValue(key, ((prev: ComposeSnapshot[K]) => applyUpdate(update, prev)) as never),
    [composeForm],
  )

  const {content, recipientMode, batchSize, batchDelayMs, rsvpListId} = snap
  const selectedGroupIds = snap.groupIds
  const scheduledAt = snap.scheduledAt ?? ''
  const setContent = useCallback((u: Updater<string>) => setSnap('content', u), [setSnap])
  const setRecipientMode = (mode: 'group' | 'individual') => setSnap('recipientMode', mode)
  const setSelectedGroupIds = (ids: number[]) => setSnap('groupIds', ids)
  const setScheduledAt = (v: string) => setSnap('scheduledAt', v || null)
  const setRsvpListId = (id: number | null) => setSnap('rsvpListId', id)
  const excludeIds = useMemo(() => new Set(parseIdList(snap.excludeIds)), [snap.excludeIds])
  const setExcludeIds = useCallback(
    (u: Updater<Set<number>>) => setSnap('excludeIds', (prev) => idsJson(applyUpdate(u, new Set(parseIdList(prev))))),
    [setSnap],
  )
  const selectedIndividualIds = useMemo(
    () => new Set(parseIdList(snap.selectedIndividualIds)),
    [snap.selectedIndividualIds],
  )
  const setSelectedIndividualIds = useCallback(
    (u: Updater<Set<number>>) =>
      setSnap('selectedIndividualIds', (prev) => idsJson(applyUpdate(u, new Set(parseIdList(prev))))),
    [setSnap],
  )

  const [messageTab, setMessageTab] = useState<'edit' | 'preview'>('edit')
  const [excludeSearch, setExcludeSearch] = useState('')
  const [debouncedExcludeSearch] = useDebouncedValue(excludeSearch, {wait: 250})
  const [excludeHighlight, setExcludeHighlight] = useState(-1)
  const excludeSearchRef = useRef<HTMLInputElement>(null)
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [missingRsvpDialog, setMissingRsvpDialog] = useState<{open: boolean; missingPersonIds: number[]}>({
    open: false,
    missingPersonIds: [],
  })
  const [sendTimeMode, setSendTimeMode] = useState<'now' | 'schedule'>('now')
  const [currentDraftId, setCurrentDraftId] = useState<number | null>(draftIdParam)
  const [individualSearch, setIndividualSearch] = useState('')
  const [debouncedIndividualSearch] = useDebouncedValue(individualSearch, {wait: 250})
  const [individualHighlight, setIndividualHighlight] = useState(-1)
  const individualSearchRef = useRef<HTMLInputElement>(null)
  const {data: rsvpContext} = useQuery({...rsvpQueries.context(rsvpListId ?? 0), enabled: !!rsvpListId})

  // Template state: one JSON field in the form (as a Draft stores it), read and patched here.
  const templateState = useMemo(() => parseTemplateState(snap.templateState), [snap.templateState])
  const selectedTemplateId = templateState ? String(templateState.templateId) : ''
  const customVarValues = useMemo(() => templateState?.customVarValues ?? {}, [templateState])
  const dateFormats = useMemo(() => templateState?.dateFormats ?? {}, [templateState])
  const dateValues = useMemo(() => {
    const out: Record<string, Date | undefined> = {}
    for (const [key, iso] of Object.entries(templateState?.dateValues ?? {})) if (iso) out[key] = new Date(iso)
    return out
  }, [templateState])
  const patchTemplate = (fn: (t: TemplateStateValue) => TemplateStateValue) =>
    setSnap('templateState', (prev) => {
      const cur = parseTemplateState(prev)
      return cur ? serializeTemplateState(fn(cur)) : prev
    })
  const setCustomVarValues = (u: Updater<Record<string, string>>) =>
    patchTemplate((t) => ({...t, customVarValues: applyUpdate(u, t.customVarValues)}))
  const setDateFormats = (u: Updater<Record<string, string>>) =>
    patchTemplate((t) => ({...t, dateFormats: applyUpdate(u, t.dateFormats)}))
  const setDateValues = (u: Updater<Record<string, Date | undefined>>) =>
    patchTemplate((t) => {
      const prev: Record<string, Date | undefined> = {}
      for (const [key, iso] of Object.entries(t.dateValues)) if (iso) prev[key] = new Date(iso)
      const iso: Record<string, string> = {}
      for (const [key, date] of Object.entries(applyUpdate(u, prev))) if (date) iso[key] = date.toISOString()
      return {...t, dateValues: iso}
    })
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

  const activeTemplateVars = useMemo(
    () => templateVarsOf(templatesList?.find((t) => String(t.id) === selectedTemplateId)?.customVariables),
    [templatesList, selectedTemplateId],
  )

  // Populate the form from the loaded draft, once per draft. A reset, so it isn't an edit.
  const [loadedDraftId, setLoadedDraftId] = useState<number | null>(null)
  useEffect(() => {
    if (!draftData || !templatesList || loadedDraftId === draftData.id) return
    const ts = parseTemplateState(draftData.templateState)
    composeForm.reset(
      {
        content: draftData.content || '',
        recipientMode: draftData.recipientMode || 'group',
        groupIds: draftData.groupIds ?? [],
        selectedIndividualIds: idsJson(parseIdList(draftData.selectedIndividualIds ?? null)),
        excludeIds: idsJson(parseIdList(draftData.excludeIds ?? null)),
        batchSize: BATCH_DEFAULTS.batchSize,
        batchDelayMs: BATCH_DEFAULTS.batchDelayMs,
        scheduledAt: draftData.scheduledAt || null,
        templateState: ts ? serializeTemplateState(ts) : null,
        rsvpListId: draftData.rsvpListId ?? null,
        fillAmericaWeekId: draftData.fillAmericaWeekId ?? null,
      },
      {keepDefaultValues: true},
    )
    // oxlint-disable-next-line react/set-state-in-effect -- the form is filled from the fetched draft
    if (draftData.scheduledAt) setSendTimeMode('schedule')
    setLoadedDraftId(draftData.id)
  }, [draftData, templatesList, loadedDraftId, composeForm])

  // Edit mode: fetch existing message and populate form
  const {data: editMessageData} = useQuery({
    ...messagesQueries.detail(editMessageId ?? 0),
    enabled: !!editMessageId,
  })

  const [loadedEditMessageId, setLoadedEditMessageId] = useState<number | null>(null)
  useEffect(() => {
    if (!editMessageData || !templatesList || loadedEditMessageId === editMessageData.id) return
    const isGroup = editMessageData.groupIds.length > 0
    // Convert scheduledAt UTC back to local datetime-local format
    let local: string | null = null
    if (editMessageData.scheduledAt) {
      const d = new Date(editMessageData.scheduledAt + (editMessageData.scheduledAt.endsWith('Z') ? '' : 'Z'))
      local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    }
    // Derive exclude/include from recipients
    const idsWith = (status: string) =>
      editMessageData.recipients.filter((r) => r.status === status).map((r) => r.personId)
    const ts = parseTemplateState(editMessageData.templateState)
    composeForm.reset(
      {
        content: editMessageData.content || '',
        recipientMode: isGroup ? 'group' : 'individual',
        groupIds: editMessageData.groupIds ?? [],
        selectedIndividualIds: isGroup ? null : idsJson(idsWith('pending')),
        excludeIds: isGroup ? idsJson(idsWith('skipped')) : null,
        batchSize: BATCH_DEFAULTS.batchSize,
        batchDelayMs: BATCH_DEFAULTS.batchDelayMs,
        scheduledAt: local,
        templateState: ts ? serializeTemplateState(ts) : null,
        rsvpListId: editMessageData.rsvpListId ?? null,
        // Editing keeps the message's own reminder row; nothing to carry.
        fillAmericaWeekId: null,
      },
      {keepDefaultValues: true},
    )
    // oxlint-disable-next-line react/set-state-in-effect -- the form is filled from the fetched message
    if (local) setSendTimeMode('schedule')
    setLoadedEditMessageId(editMessageData.id)
  }, [editMessageData, templatesList, loadedEditMessageId, composeForm])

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
    if (!templateId || templateId === 'none') {
      setSnap('templateState', null)
      return
    }
    const template = templatesList?.find((t) => String(t.id) === templateId)
    if (!template) return
    setContent(template.content)
    const dateFormatDefaults: Record<string, string> = {}
    for (const v of templateVarsOf(template.customVariables)) {
      if (v.type === 'date') dateFormatDefaults[v.name] = 'MMMM d, yyyy'
    }
    setSnap(
      'templateState',
      serializeTemplateState({
        templateId: template.id,
        customVarValues: {},
        dateValues: {},
        dateFormats: dateFormatDefaults,
      }),
    )
  }

  // --- Prayer Request ----------------------------------------------------
  // The one-press shortcut: compose opened with the configured group and template already
  // chosen, cursor on the first numbered line. Fully editable from there, and nothing about
  // the sent message records that it started here. See plans/prayer-request.md.
  // A render-time init rather than a useState initializer, because the settings that say
  // which group and template arrive a beat after mount.
  const [prayerPrefilled, setPrayerPrefilled] = useState(false)
  const [prayerFocusPending, setPrayerFocusPending] = useState(false)
  useEffect(() => {
    if (!isPrayerRequest || prayerPrefilled || !templatesList || !prayerRequest.loaded) return
    // oxlint-disable-next-line react/set-state-in-effect -- the prefill waits for the settings to load
    setPrayerPrefilled(true)
    // An unconfigured (or since-deleted) group or template leaves a plain compose. The
    // shortcut is hidden in that state, so this is only reachable by URL.
    if (prayerRequest.groupId && prayerRequest.templateId) {
      setRecipientMode('group')
      setSelectedGroupIds([prayerRequest.groupId])
      handleTemplateSelect(String(prayerRequest.templateId))
      setPrayerFocusPending(true)
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- runs once the settings and templates are in
  }, [isPrayerRequest, prayerPrefilled, templatesList, prayerRequest.loaded])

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

  const buildTemplateState = (): string | undefined => snap.templateState ?? undefined

  /** What a Draft saves: the form's values, without groups while sending to individuals. */
  const getDraftFormData = (): ComposeSnapshot => {
    const v = composeForm.state.values
    return {...v, groupIds: v.recipientMode === 'group' ? v.groupIds : []}
  }

  // --- Unsent Message (autosave/restore) ---------------------------------
  // A device-local recovery buffer, NOT a Draft. See docs/adr/0035-unsent-message-device-local.md.
  const composeKey = unsentKey({draftId: currentDraftId, editMessageId, prayerRequest: isPrayerRequest})
  // Not ready until the server copy has populated the form, or there is no server copy.
  const composeReady =
    !!templatesList &&
    (!currentDraftId || loadedDraftId === currentDraftId) &&
    (!editMessageId || loadedEditMessageId === Number(editMessageId)) &&
    // A Prayer Request's prefill is a server copy too: restoring over a form that has not
    // been prefilled yet would capture a baseline missing the group and template.
    (!isPrayerRequest || prayerPrefilled)

  // The baseline is the form as it stood once ready, captured once per context. A restored buffer
  // that differs from it is put back into the form by useFormUnsentMessage.
  const [unsentBaseline, setUnsentBaseline] = useState<{key: string; values: ComposeSnapshot} | null>(null)
  useEffect(() => {
    if (!composeReady || unsentBaseline?.key === composeKey) return
    // oxlint-disable-next-line react/set-state-in-effect -- captured after the server copy fills the form
    setUnsentBaseline({key: composeKey, values: composeForm.state.values})
  }, [composeReady, composeKey, unsentBaseline, composeForm])

  const {restoredAt, dismiss: dismissRestored} = useFormUnsentMessage(composeForm, {
    key: composeKey,
    baseline: unsentBaseline?.key === composeKey ? unsentBaseline.values : null,
  })
  // A restored buffer brings its send time with it.
  useEffect(() => {
    if (restoredAt === null) return
    // oxlint-disable-next-line react/set-state-in-effect -- follows the values the buffer restored
    setSendTimeMode(composeForm.state.values.scheduledAt ? 'schedule' : 'now')
  }, [restoredAt, composeForm])

  /** Retires the buffer without touching the form — for a successful send or explicit save. */
  const retire = () => {
    clearUnsent(composeKey)
    dismissRestored()
    setUnsentBaseline({key: composeKey, values: composeForm.state.values})
  }

  // Discard blanks the form AND detaches from whatever it was editing. Leaving the
  // draftId bound to an empty form would let the next "Save Draft" wipe the saved draft.
  const discardUnsent = () => {
    clearUnsent(composeKey)
    // A blank baseline can equal the one the buffer was restored over, so end the banner here.
    dismissRestored()
    setUnsentBaseline(null)
    composeForm.reset(
      {
        content: '',
        recipientMode: 'group',
        groupIds: [],
        selectedIndividualIds: null,
        excludeIds: null,
        batchSize: BATCH_DEFAULTS.batchSize,
        batchDelayMs: BATCH_DEFAULTS.batchDelayMs,
        scheduledAt: null,
        templateState: null,
        rsvpListId: null,
        fillAmericaWeekId: null,
      },
      {keepDefaultValues: true},
    )
    setSendTimeMode('now')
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
        fillAmericaWeekId: snap.fillAmericaWeekId,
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
                        ...templatesList
                          .toSorted((a, b) => a.name.localeCompare(b.name))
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
                                          'flex w-full items-center gap-1.5 rounded-3xl border border-transparent bg-field px-3 py-2 text-sm whitespace-nowrap transition-[color,box-shadow,background-color] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 h-9 cursor-pointer',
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
