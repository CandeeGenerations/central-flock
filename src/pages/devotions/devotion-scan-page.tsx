import {AIProgress} from '@/components/ai-progress'
import {useConfirm} from '@/components/confirm-dialog'
import {PassageSourceBadge, PassageWarningBadge} from '@/components/devotions/passage-badges'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {DatePicker} from '@/components/ui/date-time-picker'
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {useFilePicker} from '@/components/ui/file-picker'
import {Input} from '@/components/ui/input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner, Spinner} from '@/components/ui/spinner'
import {Textarea} from '@/components/ui/textarea'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {ZoomableImage} from '@/components/zoomable-image'
import {useProgressOperation} from '@/hooks/use-sse'
import {formatDate} from '@/lib/date'
import {
  type ParsedScanDevotion,
  type PoolPassage,
  type PreviousTylerDevotion,
  type ScanDraft,
  checkExistingDevotions,
  createScanDraft,
  deleteScanDraft,
  enrichParsedDevotions,
  fetchDevotions,
  importParsedDevotions,
  parseScanImage,
  pullPassagesForScan,
  updateScanDraft,
  validateParsedScan,
} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {queryKeys} from '@/lib/query-keys'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {format} from 'date-fns'
import {
  AlertTriangle,
  Camera,
  Check,
  CircleX,
  Flag,
  History,
  Pencil,
  Save,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

type ParsedDevotion = ParsedScanDevotion

interface EnrichResult {
  number: number
  fullChain: number[]
  originalNumber: number | null
  originalReference: string | null
  verseMatch: boolean | null
}

interface RowState {
  devotion: ParsedDevotion
  existing: boolean
  selected: boolean
  enrichment?: EnrichResult
}

interface ScanIssueFix {
  field: 'date' | 'number'
  value: string | number
  label: string
}

interface ScanIssue {
  code: string
  severity: 'error' | 'warning'
  rowIndex: number | null
  field?: 'date' | 'number' | 'dayOfWeek' | 'type' | 'chain'
  message: string
  fixes?: ScanIssueFix[]
  shiftAll?: number
}

const TYPE_STYLES: Record<string, string> = {
  original: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
  favorite: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  guest: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  revisit: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
}

function NotesModal({
  open,
  number,
  initialValue,
  onClose,
  onSave,
}: {
  open: boolean
  number: number | undefined
  initialValue: string
  onClose: () => void
  onSave: (value: string) => void
}) {
  const [value, setValue] = useState(initialValue)
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Notes for #{number ?? ''}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            rows={5}
            placeholder="Add notes for this devotion&hellip;"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => onSave(value)}>
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PassagePickerModal({
  open,
  currentPassageId,
  usedPassageIds,
  onClose,
  onSelect,
}: {
  open: boolean
  currentPassageId: number | undefined
  usedPassageIds: Set<number>
  onClose: () => void
  onSelect: (passage: PoolPassage) => void
}) {
  const [search, setSearch] = useState('')
  const {data: passages = [], isLoading} = useQuery({...devotionsQueries.passagesPool('available'), enabled: open})

  const filtered = passages.filter((p) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      p.title.toLowerCase().includes(q) ||
      p.bibleReference.toLowerCase().includes(q) ||
      p.subcode?.toLowerCase().includes(q)
    )
  })

  const sorted = filtered.toSorted((a, b) => {
    if (a.recorded !== b.recorded) return a.recorded ? -1 : 1
    return 0
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Select Passage</DialogTitle>
        </DialogHeader>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by title, reference, or notes…"
          className="mb-2"
          autoFocus
        />
        <div className="overflow-y-auto flex-1 -mx-6 px-6">
          {isLoading ? (
            <PageSpinner />
          ) : sorted.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No available passages found.</p>
          ) : (
            <div className="space-y-1">
              {sorted.map((p) => (
                <button
                  key={p.id}
                  className={`w-full text-left rounded-lg border p-3 hover:bg-muted/50 transition-colors cursor-pointer ${
                    p.id === currentPassageId ? 'border-primary bg-primary/5' : 'border-border'
                  }`}
                  onClick={() => onSelect(p)}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm truncate">{p.title}</span>
                    <PassageSourceBadge source={p.source} />
                    <PassageWarningBadge warnings={p.warnings} />
                    {p.recorded && (
                      <Badge variant="outline" className="text-green-700 border-green-300 shrink-0">
                        Recorded
                      </Badge>
                    )}
                    {p.id === currentPassageId && (
                      <Badge variant="secondary" className="shrink-0">
                        Current
                      </Badge>
                    )}
                    {usedPassageIds.has(p.id) && (
                      <Badge variant="secondary" className="shrink-0 ml-auto">
                        Used on this sheet
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">{p.bibleReference}</div>
                  {p.subcode && <div className="text-xs text-muted-foreground font-mono mt-0.5">{p.subcode}</div>}
                  <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{p.talkingPoints}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

const AUTO_FILL_TYLER_KEY = 'devotion-scan:auto-fill-tyler'

function readAutoFillTyler(): boolean {
  try {
    return localStorage.getItem(AUTO_FILL_TYLER_KEY) !== 'false'
  } catch {
    return true
  }
}

function PreviousTylerPickerModal({
  open,
  rowDate,
  usedNumbers,
  onClose,
  onSelect,
}: {
  open: boolean
  rowDate: string | undefined
  usedNumbers: Set<number>
  onClose: () => void
  onSelect: (devotion: PreviousTylerDevotion) => void
}) {
  const [search, setSearch] = useState('')
  const {data: devotions = [], isLoading} = useQuery({...devotionsQueries.tylerPrevious(), enabled: open})

  // With no search, default to the same month one year before the row's date.
  const lastYearMonth = rowDate ? `${Number(rowDate.slice(0, 4)) - 1}-${rowDate.slice(5, 7)}` : null
  const q = search.trim().toLowerCase()
  const filtered = devotions
    .filter((d) => {
      if (!q) return !lastYearMonth || d.date.startsWith(lastYearMonth)
      return (
        String(d.number).includes(q) ||
        d.date.includes(q) ||
        formatDate(d.date).toLowerCase().includes(q) ||
        d.title?.toLowerCase().includes(q) ||
        d.bibleReference?.toLowerCase().includes(q) ||
        d.subcode?.toLowerCase().includes(q)
      )
    })
    // Newest month first, then start of the month to the end.
    .sort((a, b) => b.date.slice(0, 7).localeCompare(a.date.slice(0, 7)) || a.date.localeCompare(b.date))

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Reuse Previous Tyler Devotion</DialogTitle>
        </DialogHeader>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by number, date, title, or reference…"
          autoFocus
        />
        {!q && lastYearMonth && (
          <p className="text-xs text-muted-foreground mb-2">
            Showing {format(new Date(`${lastYearMonth}-01T12:00:00`), 'MMMM yyyy')}. Search to find any Tyler devotion.
          </p>
        )}
        <div className="overflow-y-auto flex-1 -mx-6 px-6">
          {isLoading ? (
            <PageSpinner />
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No previous Tyler devotions found.</p>
          ) : (
            <div className="space-y-1">
              {filtered.map((d) => (
                <button
                  key={d.id}
                  className="w-full text-left rounded-lg border border-border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => onSelect(d)}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground shrink-0">#{d.number}</span>
                    <span className="text-xs text-muted-foreground shrink-0">{formatDate(d.date)}</span>
                    <span className="font-medium text-sm truncate">{d.bibleReference || '—'}</span>
                    {usedNumbers.has(d.number) && (
                      <Badge variant="secondary" className="shrink-0 ml-auto">
                        Used on this sheet
                      </Badge>
                    )}
                  </div>
                  {d.title && <div className="text-xs mt-1">{d.title}</div>}
                  {d.subcode && <div className="text-xs text-muted-foreground font-mono mt-0.5">{d.subcode}</div>}
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function isVerseMatch(row: RowState): boolean | null {
  if (!row.enrichment?.originalReference || !row.devotion.bibleReference) return null
  return row.enrichment.originalReference.trim().toLowerCase() === row.devotion.bibleReference.trim().toLowerCase()
}

function IssueNote({issue, onFix}: {issue: ScanIssue; onFix: (fix: ScanIssueFix) => void}) {
  // The row is obvious in context, so drop the "Row 12 (#2330)" prefix inline.
  const text = issue.message.replace(/^Row \d+ \(#-?\d+\)[:,]?\s*/, '')
  return (
    <p
      className={`text-[10px] leading-tight max-w-52 ${issue.severity === 'error' ? 'text-red-600' : 'text-amber-600'}`}
    >
      {text.charAt(0).toUpperCase() + text.slice(1)}
      {issue.fixes?.map((fix) => (
        <Button
          variant="link"
          size="inline"
          type="button"
          key={`${fix.field}-${fix.value}`}
          className="ml-1 underline hover:opacity-70 text-inherit"
          onClick={() => onFix(fix)}
        >
          {fix.label}
        </Button>
      ))}
    </p>
  )
}

function RowStatusIcon({row, issues}: {row: RowState; issues: ScanIssue[]}) {
  const errors = issues.filter((i) => i.severity === 'error')
  if (errors.length > 0) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <AlertTriangle className="h-4 w-4 text-red-500" />
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{errors.map((e) => e.message).join(' ')}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  const match = isVerseMatch(row)
  if (match === false) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <CircleX className="h-4 w-4 text-red-500" />
            </span>
          </TooltipTrigger>
          <TooltipContent>Verse mismatch</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }
  if (!row.devotion.bibleReference) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </span>
          </TooltipTrigger>
          <TooltipContent>Missing verse</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <Check className="h-4 w-4 text-green-500" />
          </span>
        </TooltipTrigger>
        <TooltipContent>OK</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

const routeApi = getRouteApi('/_app/devotions/scan')

const rowColumn = dataTableColumns<RowState>()
const draftColumn = dataTableColumns<ScanDraft>()

export function DevotionScanPage() {
  const navigate = useNavigate()
  const draftParam = routeApi.useSearch().draft
  const draftId = draftParam !== undefined ? String(draftParam) : null
  // No `capture`: on a phone that would open the camera only, with no way to pick a photo already taken.
  // Any image the browser can decode works (an iPhone's HEIC included); it is re-encoded as JPEG below.
  const scanPicker = useFilePicker({
    accept: 'image/*',
    onFiles: ([file]) => handleFileSelect(file),
  })
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageData, setImageData] = useState<{base64: string; mediaType: string} | null>(null)
  const {state: parseState, start: startParse} = useProgressOperation([
    {message: 'Analyzing handwritten sheet\u2026', progress: 15},
    {message: 'Reading entries with Claude\u2026', progress: 35},
    {message: 'Still reading\u2026', progress: 55},
    {message: 'Extracting devotion data\u2026', progress: 75},
  ])
  const [enriching, setEnriching] = useState(false)
  const [resultMeta, setResultMeta] = useState<{month: string; year: number} | null>(null)
  const [rows, setRows] = useState<RowState[]>([])
  const [importing, setImporting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [currentDraftId, setCurrentDraftId] = useState<number | null>(draftId ? Number(draftId) : null)
  const [editChainRow, setEditChainRow] = useState<number | null>(null)
  const [editChainValue, setEditChainValue] = useState('')
  const [editChainLoading, setEditChainLoading] = useState(false)
  const [notesRow, setNotesRow] = useState<number | null>(null)
  const [devoDetail, setDevoDetail] = useState<{
    number: number
    date: string
    devotionType: string
    subcode?: string | null
    guestSpeaker?: string | null
    guestNumber?: number | null
    referencedDevotions?: string | null
    bibleReference?: string | null
    songName?: string | null
    notes?: string | null
    produced: boolean
    rendered: boolean
    youtube: boolean
    facebookInstagram: boolean
    podcast: boolean
  } | null>(null)
  const [passagePickerRow, setPassagePickerRow] = useState<number | null>(null)
  const [tylerPickerRow, setTylerPickerRow] = useState<number | null>(null)
  const [autoFillTyler, setAutoFillTyler] = useState(readAutoFillTyler)
  const [issues, setIssues] = useState<ScanIssue[]>([])
  const [validating, setValidating] = useState(false)
  const [importAnyway, setImportAnyway] = useState(false)
  const queryClient = useQueryClient()
  const {confirm, dialog: confirmDialog} = useConfirm()

  // Re-run date/numbering validation whenever the reviewed rows change.
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      if (rows.length === 0) {
        setIssues([])
        return
      }
      setValidating(true)
      try {
        const data = await validateParsedScan<ScanIssue>({
          devotions: rows.map((r) => r.devotion),
          month: resultMeta?.month ?? null,
          year: resultMeta?.year ?? null,
        })
        if (!cancelled) setIssues(data.issues)
      } catch (err) {
        console.error('Validation failed:', err)
        if (!cancelled) setIssues([])
      } finally {
        if (!cancelled) setValidating(false)
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [rows, resultMeta])

  // Load saved drafts
  const {data: drafts, refetch: refetchDrafts} = useQuery(devotionsQueries.scanDrafts())

  const loadDraft = async (id: number) => {
    try {
      // Always read the saved draft fresh: it may have been re-saved since it was cached.
      const draft = await queryClient.fetchQuery({...devotionsQueries.scanDraft(id), staleTime: 0})
      setResultMeta({month: draft.month, year: draft.year})
      setCurrentDraftId(id)
      if (draft.imagePath) {
        setImagePreview(draft.imagePath)
      }
      await loadParsedData(draft.data.devotions, draft.month, draft.year)
    } catch {
      toast.error('Failed to load draft')
    }
  }

  // Load the draft once if the URL has ?draft=id. The ref stops a re-render (or React's dev
  // double effect) from loading it again over edits made since.
  const loadedUrlDraft = useRef<string | null>(null)
  useEffect(() => {
    if (!draftId || loadedUrlDraft.current === draftId) return
    loadedUrlDraft.current = draftId
    void loadDraft(Number(draftId))
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- load once per draft id, not per render
  }, [draftId])

  const handleFileSelect = (file: File) => {
    if (file.type && !file.type.startsWith('image/')) {
      toast.error('Please select a photo of the sheet')
      return
    }

    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      let {width, height} = img
      const maxDim = 2048
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height)
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
      setImagePreview(dataUrl)
      const base64 = dataUrl.split(',')[1]
      setImageData({base64, mediaType: 'image/jpeg'})
      setResultMeta(null)
      setRows([])
      // A new photo is a new sheet: its parse saves a new draft instead of overwriting the one open.
      setCurrentDraftId(null)
      if (draftId) navigate({to: '/devotions/scan', search: {}, replace: true})
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      toast.error("Couldn't read that image. Try a JPEG or PNG.")
    }
    img.src = url
  }

  async function loadParsedData(devotions: ParsedDevotion[], month: string, year: number) {
    // Check existing
    const numbers = devotions.map((d) => d.number)
    const {existing} = await checkExistingDevotions(numbers)
    const existingSet = new Set(existing)

    // Enrich revisits
    setEnriching(true)
    let enrichments: EnrichResult[] = []
    try {
      enrichments = await enrichParsedDevotions<EnrichResult>(devotions)
    } catch (err) {
      console.error('Enrich failed:', err)
    }
    setEnriching(false)

    const enrichMap = new Map(enrichments.map((e) => [e.number, e]))

    // Pull or generate passages only for Tyler devotions that don't already have one
    const tylerIndicesNeedingPassage: number[] = []
    devotions.forEach((d, i) => {
      if (
        autoFillTyler &&
        d.devotionType === 'guest' &&
        d.guestSpeaker === 'Tyler' &&
        !d.generatedPassageId &&
        !d.reusedFromNumber
      ) {
        tylerIndicesNeedingPassage.push(i)
      }
    })

    const passageMap = new Map<
      number,
      {
        id: number
        title: string
        bibleReference: string
        talkingPoints: string
        subcode: string | null
        recorded: boolean
        plannedDate: string | null
      }
    >()
    if (tylerIndicesNeedingPassage.length > 0) {
      try {
        const pullResult = await pullPassagesForScan(tylerIndicesNeedingPassage.map((idx) => devotions[idx].date))
        tylerIndicesNeedingPassage.forEach((idx, j) => {
          const passage = pullResult.bySlot[j]
          if (passage) passageMap.set(idx, passage)
        })
        const fromPoolMsg =
          pullResult.fromPool > 0
            ? `${pullResult.fromPool} from pool` +
              (pullResult.onPlannedDate > 0 ? ` (${pullResult.onPlannedDate} on their planned day)` : '')
            : ''
        const generatedMsg = pullResult.generated > 0 ? `${pullResult.generated} freshly generated` : ''
        const similarMsg =
          pullResult.similar > 0 ? `${pullResult.similar} left in the pool for repeating earlier points` : ''
        const parts = [fromPoolMsg, generatedMsg, similarMsg].filter(Boolean).join(', ')
        toast.success(`Assigned ${pullResult.passages.length} passages to Tyler devotions (${parts})`)
      } catch (err) {
        console.error('Passage pull failed:', err)
        toast.error('Failed to generate passages for Tyler devotions')
      }
    }

    const nextRows = devotions.map((d, i): RowState => {
      const enrichment = enrichMap.get(d.number)
      // If enrichment found the full chain, update referencedDevotions
      const updatedDevotion = {...d}
      if (enrichment?.fullChain.length) {
        updatedDevotion.referencedDevotions = enrichment.fullChain
      }
      // Attach generated passage data to Tyler devotions (only for newly pulled)
      const passage = passageMap.get(i)
      if (passage) {
        updatedDevotion.generatedTitle = passage.title
        updatedDevotion.generatedBibleReference = passage.bibleReference
        updatedDevotion.generatedTalkingPoints = passage.talkingPoints
        updatedDevotion.generatedPassageId = passage.id
        updatedDevotion.generatedRecorded = passage.recorded
        if (passage.subcode) {
          updatedDevotion.subcode = passage.subcode
        }
        if (!updatedDevotion.bibleReference) {
          updatedDevotion.bibleReference = passage.bibleReference
        }
      }
      // If verse doesn't match and we have the original's reference, flag it
      return {
        devotion: updatedDevotion,
        existing: existingSet.has(d.number),
        selected: !existingSet.has(d.number),
        enrichment,
      }
    })
    setRows(nextRows)

    const dupCount = devotions.filter((d) => existingSet.has(d.number)).length
    toast.success(
      `Loaded ${devotions.length} devotions for ${month} ${year}` +
        (dupCount > 0 ? ` (${dupCount} already exist)` : ''),
    )
    return nextRows
  }

  const handleParse = async () => {
    if (!imageData) return
    try {
      const data = await startParse(() =>
        parseScanImage<{month: string; year: number; devotions: ParsedDevotion[]}>(
          imageData.base64,
          imageData.mediaType,
        ),
      )
      const meta = {month: data.month, year: data.year}
      setResultMeta(meta)
      const parsedRows = await loadParsedData(data.devotions, data.month, data.year)
      // Save straight away, so a sheet photographed and parsed on the phone is waiting in
      // Saved Drafts on the computer (and the AI read isn't lost if this tab closes).
      if (parsedRows.length > 0)
        await saveDraft(meta, parsedRows, 'Saved as a draft. Finish it here or on another device.')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to parse image')
    }
  }

  const saveDraft = async (meta: {month: string; year: number}, draftRows: RowState[], successMessage: string) => {
    setSaving(true)
    try {
      // Only send image if it's a new data URL (not an already-stored path)
      const isNewImage = imagePreview?.startsWith('data:')
      const body = {
        month: meta.month,
        year: meta.year,
        devotions: draftRows.map((r) => r.devotion),
        image: isNewImage ? imagePreview : undefined,
      }
      if (currentDraftId) {
        await updateScanDraft(currentDraftId, body)
      } else {
        const result = await createScanDraft(body)
        setCurrentDraftId(result.id)
      }
      toast.success(successMessage)
      refetchDrafts()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save draft')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveDraft = async () => {
    if (!resultMeta || rows.length === 0) return
    await saveDraft(resultMeta, rows, 'Draft saved')
  }

  const handleDeleteDraft = async (id: number) => {
    // A failed delete was never reported here; the draft list refetch shows what's left.
    await deleteScanDraft(id).catch(() => undefined)
    refetchDrafts()
    if (draftId === String(id) || currentDraftId === id) {
      setResultMeta(null)
      setRows([])
      setImagePreview(null)
      setImageData(null)
      setCurrentDraftId(null)
      navigate({to: '/devotions/scan', search: {}, replace: true})
    }
    toast.success('Draft deleted')
  }

  const handleImport = async () => {
    const selectedRows = rows.filter((r) => r.selected)
    const selected = selectedRows.map((r) => r.devotion)
    if (selected.length === 0) {
      toast.error('No rows selected')
      return
    }
    const passageCounts = new Map<number, number>()
    for (const r of selectedRows) {
      const pid = r.devotion.generatedPassageId
      if (pid != null) passageCounts.set(pid, (passageCounts.get(pid) ?? 0) + 1)
    }
    if ([...passageCounts.values()].some((c) => c > 1)) {
      toast.error('Same passage assigned to multiple devotions. Resolve duplicates before importing.')
      return
    }
    setImporting(true)
    try {
      const data = await importParsedDevotions(selected)
      toast.success(`Imported: ${data.inserted} new, ${data.updated} updated`)
      if (data.errors.length > 0) {
        toast.error(`${data.errors.length} errors: ${data.errors.slice(0, 3).join(', ')}`)
      }
      navigate({to: '/devotions'})
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to import')
    } finally {
      setImporting(false)
    }
  }

  const updateRow = async (index: number, patch: Partial<ParsedDevotion>) => {
    setRows((prev) => prev.map((r, i) => (i === index ? {...r, devotion: {...r.devotion, ...patch}} : r)))
    if (patch.number != null) {
      try {
        const {existing} = await checkExistingDevotions([patch.number])
        setRows((prev) => prev.map((r, i) => (i === index ? {...r, existing: existing.includes(patch.number!)} : r)))
      } catch {
        /* ignore */
      }
    }
  }

  const applyFix = (rowIndex: number, fix: ScanIssueFix) => {
    if (fix.field === 'number') updateRow(rowIndex, {number: Number(fix.value)})
    else updateRow(rowIndex, {date: String(fix.value)})
  }

  const refreshExisting = async (next: RowState[]) => {
    try {
      const {existing} = await checkExistingDevotions(next.map((r) => r.devotion.number))
      const existingSet = new Set(existing)
      setRows((prev) => prev.map((r) => ({...r, existing: existingSet.has(r.devotion.number)})))
    } catch {
      /* ignore */
    }
  }

  // Shift every devotion number by the same delta — the usual repair when a
  // misread day threw the whole sheet's numbering off by one.
  const shiftAllNumbers = async (delta: number) => {
    const shifted = rows.map((r) => ({...r, devotion: {...r.devotion, number: r.devotion.number + delta}}))
    setRows(shifted)
    toast.success(`Shifted ${shifted.length} numbers by ${delta > 0 ? '+' : ''}${delta}`)
    await refreshExisting(shifted)
  }

  // Re-derive every number from the earliest row's date/number pair, one per day.
  const renumberFromFirst = async () => {
    const dated = rows.filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.devotion.date))
    if (dated.length === 0) return
    const anchor = dated.reduce((a, b) => (a.devotion.date <= b.devotion.date ? a : b))
    const anchorDay = Date.parse(`${anchor.devotion.date}T00:00:00Z`)
    const renumbered = rows.map((r) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.devotion.date)) return r
      const days = Math.round((Date.parse(`${r.devotion.date}T00:00:00Z`) - anchorDay) / 86400000)
      return {...r, devotion: {...r.devotion, number: anchor.devotion.number + days}}
    })
    setRows(renumbered)
    toast.success(`Renumbered from #${anchor.devotion.number} on ${anchor.devotion.date}`)
    await refreshExisting(renumbered)
  }

  const toggleRow = (index: number) => {
    setRows((prev) => prev.map((r, i) => (i === index ? {...r, selected: !r.selected} : r)))
  }

  const toggleAll = (selected: boolean) => {
    setRows((prev) => prev.map((r) => ({...r, selected})))
  }

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index))
  }

  const toggleFlag = (index: number) => {
    setRows((prev) =>
      prev.map((r, i) => (i === index ? {...r, devotion: {...r.devotion, flagged: !r.devotion.flagged}} : r)),
    )
  }

  const openNotes = (index: number) => {
    setNotesRow(index)
  }

  const saveNotes = (value: string) => {
    if (notesRow === null) return
    const trimmed = value.trim()
    setRows((prev) =>
      prev.map((r, i) => (i === notesRow ? {...r, devotion: {...r.devotion, notes: trimmed || null}} : r)),
    )
    setNotesRow(null)
  }

  const handlePassageSelect = (passage: PoolPassage) => {
    if (passagePickerRow === null) return
    setRows((prev) =>
      prev.map((r, i) =>
        i === passagePickerRow
          ? {
              ...r,
              devotion: {
                ...r.devotion,
                generatedTitle: passage.title,
                generatedBibleReference: passage.bibleReference,
                generatedTalkingPoints: passage.talkingPoints,
                generatedPassageId: passage.id,
                generatedRecorded: passage.recorded,
                bibleReference: passage.bibleReference,
                subcode: passage.subcode ?? null,
                reusedFromNumber: undefined,
              },
            }
          : r,
      ),
    )
    queryClient.invalidateQueries({queryKey: queryKeys.passagesPool()})
    setPassagePickerRow(null)
    toast.success(`Assigned "${passage.title}"`)
  }

  const handlePreviousTylerSelect = (prev: PreviousTylerDevotion) => {
    if (tylerPickerRow === null) return
    setRows((rs) =>
      rs.map((r, i) => {
        if (i !== tylerPickerRow) return r
        const oldNote = r.devotion.reusedFromNumber ? `Revisit of Tyler #${r.devotion.reusedFromNumber}` : null
        const baseNotes = (r.devotion.notes && r.devotion.notes !== oldNote ? r.devotion.notes : '').trim()
        const note = `Revisit of Tyler #${prev.number}`
        return {
          ...r,
          devotion: {
            ...r.devotion,
            // Drop any pool passage so it stays available for a future sheet.
            generatedPassageId: undefined,
            generatedRecorded: undefined,
            generatedBibleReference: undefined,
            generatedTitle: prev.title ?? undefined,
            generatedTalkingPoints: prev.talkingPoints ?? undefined,
            bibleReference: prev.bibleReference,
            subcode: prev.subcode,
            reusedFromNumber: prev.number,
            notes: baseNotes ? `${baseNotes}\n${note}` : note,
          },
        }
      }),
    )
    setTylerPickerRow(null)
    toast.success(`Reusing Tyler #${prev.number}${prev.bibleReference ? ` (${prev.bibleReference})` : ''}`)
  }

  const handleEditChainSave = async () => {
    if (editChainRow === null) return
    const num = Number(editChainValue)
    if (!num) {
      toast.error('Enter a valid number')
      return
    }
    setEditChainLoading(true)
    try {
      const row = rows[editChainRow]
      const tempDevo = {...row.devotion, referencedDevotions: [num]}
      const enrichments = await enrichParsedDevotions<EnrichResult>([
        {
          number: tempDevo.number,
          devotionType: tempDevo.devotionType,
          referencedDevotions: [num],
          bibleReference: tempDevo.bibleReference,
        },
      ])
      const enrichment = enrichments[0]
      setRows((prev) =>
        prev.map((r, i) =>
          i === editChainRow
            ? {
                ...r,
                devotion: {
                  ...r.devotion,
                  referencedDevotions: enrichment?.fullChain.length ? enrichment.fullChain : [num],
                },
                enrichment,
              }
            : r,
        ),
      )
      setEditChainRow(null)
      toast.success('Chain updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update chain')
    } finally {
      setEditChainLoading(false)
    }
  }

  const showDevoDetail = async (num: number) => {
    try {
      const data = await fetchDevotions({search: String(num), limit: 1})
      if (data.data?.[0]) {
        setDevoDetail(data.data[0])
      } else {
        toast.error(`Devotion #${num} not found in database`)
      }
    } catch {
      toast.error('Failed to load devotion')
    }
  }

  const selectedCount = rows.filter((r) => r.selected).length
  const existingCount = rows.filter((r) => r.existing).length
  const newCount = rows.filter((r) => !r.existing).length
  const verseMismatches = rows.filter((r) => isVerseMatch(r) === false).length
  const missingVerses = rows.filter((r) => !r.devotion.bibleReference && r.devotion.devotionType !== 'guest').length

  // A passage may only be assigned to one selected devotion. Flag any passage
  // assigned to two or more selected rows so duplicates can't be imported.
  const passageIdCounts = new Map<number, number>()
  for (const r of rows) {
    const pid = r.devotion.generatedPassageId
    if (r.selected && pid != null) passageIdCounts.set(pid, (passageIdCounts.get(pid) ?? 0) + 1)
  }
  const duplicatePassageIds = new Set([...passageIdCounts.entries()].filter(([, c]) => c > 1).map(([id]) => id))
  const isDuplicatePassageRow = (row: RowState) =>
    row.selected && row.devotion.generatedPassageId != null && duplicatePassageIds.has(row.devotion.generatedPassageId)
  const duplicatePassageCount = rows.filter(isDuplicatePassageRow).length

  const sheetIssues = issues.filter((i) => i.rowIndex === null)
  const issuesByRow = new Map<number, ScanIssue[]>()
  for (const issue of issues) {
    if (issue.rowIndex === null) continue
    issuesByRow.set(issue.rowIndex, [...(issuesByRow.get(issue.rowIndex) ?? []), issue])
  }
  const rowIssues = (index: number) => issuesByRow.get(index) ?? []
  const errorCount = issues.filter((i) => i.severity === 'error').length
  const hasNumberingIssue = issues.some((i) =>
    ['number_gap', 'number_out_of_order', 'number_date_mismatch', 'duplicate_number'].includes(i.code),
  )
  const warningCount = issues.filter((i) => i.severity === 'warning').length
  // Only errors on rows actually being imported (plus sheet-wide ones) block import.
  const blockingErrors = issues.filter(
    (i) => i.severity === 'error' && (i.rowIndex === null || rows[i.rowIndex]?.selected),
  ).length

  const rowColumns = rowColumn.columns([
    rowColumn.display({
      id: 'status',
      header: '',
      meta: {headerClassName: 'w-8', cellClassName: 'px-2'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        const rIssues = rowIssues(i)
        return (
          <>
            <RowStatusIcon row={row} issues={rIssues} />
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'select',
      header: () => (
        <Checkbox checked={selectedCount === rows.length} onCheckedChange={(checked) => toggleAll(!!checked)} />
      ),
      meta: {headerClassName: 'w-10'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        return (
          <>
            <Checkbox checked={row.selected} onCheckedChange={() => toggleRow(i)} />
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: '!align-top'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        const rIssues = rowIssues(i)
        const dateIssues = rIssues.filter((x) => x.field === 'date' || x.field === 'dayOfWeek')
        return (
          <>
            <div className="space-y-1">
              <DatePicker value={row.devotion.date} onChange={(v) => updateRow(i, {date: v})} />
              {dateIssues.map((issue, j) => (
                <IssueNote key={j} issue={issue} onFix={(fix) => applyFix(i, fix)} />
              ))}
            </div>
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'number',
      header: '#',
      meta: {cellClassName: '!align-top'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        const rIssues = rowIssues(i)
        const numberIssues = rIssues.filter((x) => x.field === 'number')
        const otherIssues = rIssues.filter((x) => x.field === 'type' || x.field === 'chain')
        return (
          <>
            <div className="space-y-1">
              <Input
                type="number"
                value={row.devotion.number}
                onChange={(e) => updateRow(i, {number: Number(e.target.value)})}
                className={`w-30 h-8 text-xs ${numberIssues.some((x) => x.severity === 'error') ? 'border-red-400' : ''}`}
              />
              {row.existing && <p className="text-[10px] text-amber-600">Duplicate #</p>}
              {numberIssues.map((issue, j) => (
                <IssueNote key={j} issue={issue} onFix={(fix) => applyFix(i, fix)} />
              ))}
              {otherIssues.map((issue, j) => (
                <IssueNote key={`o${j}`} issue={issue} onFix={(fix) => applyFix(i, fix)} />
              ))}
            </div>
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'type',
      header: 'Type',
      meta: {cellClassName: '!align-top'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        return (
          <>
            <Select
              value={
                row.devotion.devotionType === 'guest'
                  ? `guest-${row.devotion.guestSpeaker || ''}`
                  : row.devotion.devotionType
              }
              onValueChange={(v) => {
                if (v.startsWith('guest-')) {
                  updateRow(i, {devotionType: 'guest', guestSpeaker: v.replace('guest-', '')})
                } else {
                  updateRow(i, {devotionType: v as ParsedDevotion['devotionType'], guestSpeaker: null})
                }
              }}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="original">Original</SelectItem>
                <SelectItem value="favorite">Favorite</SelectItem>
                <SelectItem value="revisit">Revisit</SelectItem>
                <SelectItem value="guest-Tyler">Guest - Tyler</SelectItem>
                <SelectItem value="guest-Gabe">Guest - Gabe</SelectItem>
                <SelectItem value="guest-Ed">Guest - Ed</SelectItem>
              </SelectContent>
            </Select>
            {row.devotion.devotionType === 'guest' && row.devotion.guestSpeaker === 'Tyler' && (
              <div className="mt-1 space-y-0.5">
                {row.devotion.reusedFromNumber ? (
                  <button
                    className="flex items-center gap-1 text-xs text-sky-600 hover:text-sky-800 cursor-pointer"
                    onClick={() => setTylerPickerRow(i)}
                  >
                    <History className="h-3 w-3 shrink-0" />
                    <span className="truncate max-w-28">
                      Reuse #{row.devotion.reusedFromNumber}
                      {row.devotion.generatedTitle ? ` · ${row.devotion.generatedTitle}` : ''}
                    </span>
                  </button>
                ) : row.devotion.generatedTitle ? (
                  <button
                    className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-800 cursor-pointer"
                    onClick={() => setPassagePickerRow(i)}
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="truncate max-w-28">{row.devotion.generatedTitle}</span>
                    {row.devotion.generatedRecorded && <Check className="h-3 w-3 text-green-600 shrink-0" />}
                  </button>
                ) : (
                  <button
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => setPassagePickerRow(i)}
                  >
                    <Sparkles className="h-3 w-3" />
                    Pick passage…
                  </button>
                )}
                {row.devotion.reusedFromNumber ? (
                  <button
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => setPassagePickerRow(i)}
                  >
                    <Sparkles className="h-3 w-3" />
                    Pick new passage…
                  </button>
                ) : (
                  <button
                    className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => setTylerPickerRow(i)}
                  >
                    <History className="h-3 w-3" />
                    Reuse previous…
                  </button>
                )}
                {row.devotion.subcode && (
                  <p className="text-[10px] text-muted-foreground font-mono truncate max-w-32">
                    {row.devotion.subcode}
                  </p>
                )}
                {isDuplicatePassageRow(row) && (
                  <p className="flex items-center gap-1 text-[10px] text-red-600">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    Passage used by another devo
                  </p>
                )}
              </div>
            )}
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'reference',
      header: 'Reference',
      meta: {cellClassName: '!align-top'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        return (
          <>
            <div className="space-y-1">
              <Input
                value={row.devotion.bibleReference || ''}
                onChange={(e) => updateRow(i, {bibleReference: e.target.value || null})}
                className={`w-44 h-8 text-xs ${isVerseMatch(row) === false ? 'border-red-400' : !row.devotion.bibleReference ? 'border-amber-400' : ''}`}
                placeholder="e.g. John 3:16"
              />
              {isVerseMatch(row) === false && row.enrichment?.originalReference && (
                <p className="text-[10px] text-red-600">
                  Original #{row.enrichment.originalNumber}: {row.enrichment.originalReference}{' '}
                  <Button
                    variant="link"
                    size="inline"
                    type="button"
                    className="underline hover:text-red-800 text-inherit"
                    onClick={() => updateRow(i, {bibleReference: row.enrichment!.originalReference})}
                  >
                    Use this
                  </Button>
                </p>
              )}
            </div>
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'song',
      header: 'Song',
      meta: {cellClassName: '!align-top'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        return (
          <>
            <Input
              value={row.devotion.songName || ''}
              onChange={(e) => updateRow(i, {songName: e.target.value || null})}
              className="w-40 h-8 text-xs"
              placeholder="Song name"
            />
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'chain',
      header: 'Chain',

      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        return (
          <>
            {row.devotion.devotionType === 'revisit' ? (
              <div className="flex items-center gap-1">
                <span className="text-xs">
                  {row.devotion.referencedDevotions.map((n, j) => (
                    <span key={n}>
                      {j > 0 && <span className="text-muted-foreground"> → </span>}
                      <Button
                        variant="link"
                        size="inline"
                        type="button"
                        className="text-primary"
                        onClick={() => showDevoDetail(n)}
                      >
                        #{n}
                      </Button>
                    </span>
                  ))}
                  {row.devotion.referencedDevotions.length === 0 && <span className="text-muted-foreground">none</span>}
                </span>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Edit reference number"
                        className="shrink-0"
                        onClick={() => {
                          setEditChainRow(i)
                          setEditChainValue(String(row.devotion.referencedDevotions[0] || ''))
                        }}
                      >
                        <Pencil className="text-muted-foreground" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Edit reference number</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">&mdash;</span>
            )}
          </>
        )
      },
    }),
    rowColumn.display({
      id: 'actions',
      header: '',
      meta: {headerClassName: 'w-24'},
      cell: ({row: tableRow}) => {
        const i = tableRow.index
        const row = tableRow.original
        return (
          <>
            <div className="flex items-center gap-1">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon-xs" onClick={() => toggleFlag(i)}>
                      <Flag
                        className={`h-3.5 w-3.5 ${row.devotion.flagged ? 'text-red-500 fill-red-500' : 'text-muted-foreground'}`}
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{row.devotion.flagged ? 'Unflag' : 'Flag'}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon-xs" onClick={() => openNotes(i)}>
                      <StickyNote
                        className={`h-3.5 w-3.5 ${row.devotion.notes ? 'text-amber-500 fill-amber-100' : 'text-muted-foreground'}`}
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{row.devotion.notes ? 'Edit notes' : 'Add notes'}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Remove row"
                className="hover:bg-destructive/10"
                onClick={() => removeRow(i)}
              >
                <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
              </Button>
            </div>
          </>
        )
      },
    }),
  ])

  const draftColumns = draftColumn.columns([
    draftColumn.display({
      id: 'name',
      header: 'Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => `${row.original.month} ${row.original.year}`,
    }),
    draftColumn.display({
      id: 'count',
      header: 'Devotions',
      cell: ({row}) => <Badge variant="secondary">{row.original.count}</Badge>,
    }),
    draftColumn.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
      cell: ({row}) => new Date(row.original.createdAt + 'Z').toLocaleDateString(),
    }),
    draftColumn.display({
      id: 'delete',
      header: '',
      meta: {headerClassName: 'w-10', stopRowClick: true},
      cell: ({row}) => (
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDeleteDraft(row.original.id)}>
          <Trash2 className="h-3.5 w-3.5 text-destructive" />
        </Button>
      ),
    }),
  ])

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      {confirmDialog}
      <h2 className="text-2xl font-bold">Scan Handwritten Sheet</h2>

      {/* Saved Drafts */}
      {drafts && drafts.length > 0 && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Saved Drafts</CardTitle>
          </CardHeader>
          <DataTable
            data={drafts}
            columns={draftColumns}
            getRowId={(d) => String(d.id)}
            onRowClick={(d) => loadDraft(d.id)}
            containerClassName="overflow-x-auto border-t"
          />
        </Card>
      )}

      {/* Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Camera className="h-4 w-4" />
            Upload Photo
          </CardTitle>
        </CardHeader>
        <CardContent>
          {scanPicker.input}

          <div
            className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
              dragging ? 'border-primary bg-primary/5' : 'border-border'
            }`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              const file = e.dataTransfer.files?.[0]
              if (file) handleFileSelect(file)
            }}
          >
            {imagePreview ? (
              <div className="space-y-4">
                <div
                  className="border rounded-lg overflow-hidden max-w-xl mx-auto cursor-pointer relative group"
                  onClick={() => setLightboxOpen(true)}
                >
                  <img src={imagePreview} alt="Uploaded sheet" className="w-full" />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/20 transition-colors">
                    <ZoomIn className="h-8 w-8 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </div>
                <div className="flex gap-2 justify-center">
                  <Button variant="outline" size="sm" onClick={scanPicker.open}>
                    <Upload className="h-4 w-4 mr-1.5" />
                    Replace
                  </Button>
                  {imageData && (
                    <Button size="sm" onClick={handleParse} disabled={parseState.isRunning}>
                      {parseState.isRunning ? (
                        <>
                          <Spinner size="sm" tone="current" className="mr-1.5" />
                          Parsing with AI...
                        </>
                      ) : (
                        <>
                          <Camera className="h-4 w-4 mr-1.5" />
                          {resultMeta ? 'Re-parse' : 'Parse Image'}
                        </>
                      )}
                    </Button>
                  )}
                </div>
                <div className="flex items-center justify-center gap-2 text-sm">
                  <Checkbox
                    id="auto-fill-tyler"
                    checked={autoFillTyler}
                    onCheckedChange={(checked) => {
                      setAutoFillTyler(!!checked)
                      try {
                        localStorage.setItem(AUTO_FILL_TYLER_KEY, String(!!checked))
                      } catch {
                        /* ignore */
                      }
                    }}
                  />
                  <label htmlFor="auto-fill-tyler" className="cursor-pointer text-muted-foreground">
                    Auto-fill Tyler devotions with pool passages
                  </label>
                </div>
                {parseState.isRunning && (
                  <AIProgress message={parseState.message} progress={parseState.progress} className="mt-3" />
                )}
              </div>
            ) : (
              <div className="space-y-2 cursor-pointer" onClick={scanPicker.open}>
                <Upload className="h-8 w-8 mx-auto text-muted-foreground" />
                <p className="text-sm font-medium">Drop a photo here or click to browse</p>
                <p className="text-xs text-muted-foreground">On a phone, take a photo or pick one from your library</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Validation */}
      {rows.length > 0 && (issues.length > 0 || validating) && (
        <Card size="sm" className={errorCount > 0 ? 'border-red-300 dark:border-red-800' : 'border-amber-300'}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 flex-wrap">
              <AlertTriangle className={`h-4 w-4 ${errorCount > 0 ? 'text-red-500' : 'text-amber-500'}`} />
              Date &amp; Numbering Checks
              {errorCount > 0 && (
                <Badge className="bg-red-100 text-red-800">
                  {errorCount} error{errorCount > 1 ? 's' : ''}
                </Badge>
              )}
              {warningCount > 0 && (
                <Badge className="bg-amber-100 text-amber-800">
                  {warningCount} warning{warningCount > 1 ? 's' : ''}
                </Badge>
              )}
              {validating && <Spinner size="sm" />}
              {hasNumberingIssue && (
                <Button variant="outline" size="sm" className="ml-auto" onClick={renumberFromFirst}>
                  Renumber by date
                </Button>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 border-t pt-4">
            {[...sheetIssues, ...issues.filter((i) => i.rowIndex !== null)].slice(0, 40).map((issue, i) => (
              <div key={`${issue.code}-${issue.rowIndex}-${i}`} className="flex items-start gap-2 text-xs">
                <span
                  className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                    issue.severity === 'error' ? 'bg-red-500' : 'bg-amber-500'
                  }`}
                />
                <span className="flex-1">
                  <span className={issue.severity === 'error' ? 'text-red-700 dark:text-red-400' : ''}>
                    {issue.message}
                  </span>
                  {issue.shiftAll != null && (
                    <Button
                      variant="link"
                      size="inline"
                      type="button"
                      className="ml-2 underline hover:text-foreground text-inherit"
                      onClick={() => shiftAllNumbers(issue.shiftAll!)}
                    >
                      Shift all numbers by {issue.shiftAll > 0 ? '+' : ''}
                      {issue.shiftAll}
                    </Button>
                  )}
                  {issue.rowIndex !== null &&
                    issue.fixes?.map((fix) => (
                      <Button
                        variant="link"
                        size="inline"
                        type="button"
                        key={`${fix.field}-${fix.value}`}
                        className="ml-2 underline hover:text-foreground text-inherit"
                        onClick={() => applyFix(issue.rowIndex!, fix)}
                      >
                        {fix.label}
                      </Button>
                    ))}
                </span>
              </div>
            ))}
            {issues.length > 40 && (
              <p className="text-xs text-muted-foreground">&hellip;and {issues.length - 40} more.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Parsed Results */}
      {rows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 flex-wrap">
              Review Parsed Data
              {resultMeta && (
                <Badge variant="secondary">
                  {resultMeta.month} {resultMeta.year}
                </Badge>
              )}
              {newCount > 0 && <Badge className="bg-green-100 text-green-800">{newCount} new</Badge>}
              {existingCount > 0 && <Badge className="bg-amber-100 text-amber-800">{existingCount} existing</Badge>}
              {missingVerses > 0 && (
                <Badge className="bg-amber-100 text-amber-800">
                  {missingVerses} missing verse{missingVerses > 1 ? 's' : ''}
                </Badge>
              )}
              {verseMismatches > 0 && (
                <Badge className="bg-red-100 text-red-800">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  {verseMismatches} verse mismatch{verseMismatches > 1 ? 'es' : ''}
                </Badge>
              )}
              {duplicatePassageCount > 0 && (
                <Badge className="bg-red-100 text-red-800">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  {duplicatePassageCount} duplicate passage{duplicatePassageCount > 1 ? 's' : ''}
                </Badge>
              )}
              {enriching && <Spinner size="sm" />}
            </CardTitle>
          </CardHeader>
          <DataTable
            data={rows}
            columns={rowColumns}
            rowClassName={(tableRow) => {
              const row = tableRow.original
              const rIssues = rowIssues(tableRow.index)
              const hasError = rIssues.some((x) => x.severity === 'error')
              return row.existing && !row.selected
                ? 'opacity-50'
                : hasError || isDuplicatePassageRow(row) || isVerseMatch(row) === false
                  ? 'bg-red-50 dark:bg-red-950/20'
                  : rIssues.length > 0 || row.existing
                    ? 'bg-amber-50 dark:bg-amber-950/20'
                    : undefined
            }}
            containerClassName="overflow-x-auto border-t"
          />
          <CardContent className="space-y-4">
            {/* Summary */}
            <div className="flex flex-wrap gap-2 text-sm">
              {(['original', 'favorite', 'guest', 'revisit'] as const).map((type) => {
                const count = rows.filter((r) => r.devotion.devotionType === type).length
                if (count === 0) return null
                return (
                  <Badge key={type} variant="outline" className={TYPE_STYLES[type]}>
                    {type}: {count}
                  </Badge>
                )
              })}
              <span className="text-muted-foreground">|</span>
              <span className="text-sm text-muted-foreground">{selectedCount} selected for import</span>
            </div>

            {existingCount > 0 && (
              <p className="text-sm text-amber-600">
                {existingCount} devotion{existingCount > 1 ? 's' : ''} already exist. Select them to override.
              </p>
            )}

            {verseMismatches > 0 && (
              <p className="text-sm text-red-600">
                {verseMismatches} verse{verseMismatches > 1 ? "s don't" : " doesn't"} match the original devotion. Check
                the red-highlighted rows.
              </p>
            )}

            {duplicatePassageCount > 0 && (
              <p className="text-sm text-red-600">
                {duplicatePassageCount} selected devotion{duplicatePassageCount > 1 ? 's share' : ' shares'} a passage
                already assigned to another. Pick a different passage before importing.
              </p>
            )}

            {blockingErrors > 0 && (
              <div className="flex items-center gap-2 text-sm text-red-600">
                <Checkbox
                  id="import-anyway"
                  checked={importAnyway}
                  onCheckedChange={(checked) => setImportAnyway(!!checked)}
                />
                <label htmlFor="import-anyway" className="cursor-pointer">
                  {blockingErrors} date/numbering error{blockingErrors > 1 ? 's' : ''} in the rows to import. Import
                  anyway.
                </label>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  // Parsing saves a draft, so Discard deletes it too; otherwise it would linger in Saved Drafts.
                  const discard = () => {
                    if (currentDraftId) void handleDeleteDraft(currentDraftId)
                    setResultMeta(null)
                    setRows([])
                    setCurrentDraftId(null)
                    setImportAnyway(false)
                  }
                  if (!currentDraftId) return discard()
                  confirm({
                    title: 'Discard this sheet?',
                    description: 'Its saved draft is deleted too. This cannot be undone.',
                    confirmLabel: 'Discard',
                    onConfirm: discard,
                  })
                }}
              >
                <Trash2 className="h-4 w-4 mr-1.5" />
                Discard
              </Button>
              <Button variant="outline" size="sm" onClick={handleSaveDraft} disabled={saving}>
                {saving ? <Spinner size="sm" tone="current" className="mr-1.5" /> : <Save className="h-4 w-4 mr-1.5" />}
                Save Draft
              </Button>
              <Button
                size="sm"
                onClick={handleImport}
                disabled={
                  importing || selectedCount === 0 || duplicatePassageCount > 0 || (blockingErrors > 0 && !importAnyway)
                }
              >
                {importing ? (
                  <>
                    <Spinner size="sm" tone="current" className="mr-1.5" />
                    Importing...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 mr-1.5" />
                    Approve &amp; Import ({selectedCount})
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Image Lightbox */}
      {/* Edit Chain Modal */}
      <Dialog open={editChainRow !== null} onOpenChange={(open) => !open && setEditChainRow(null)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>
              Edit Reference for #{editChainRow !== null ? rows[editChainRow]?.devotion.number : ''}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Enter the first referenced devotion number. The full chain will be resolved automatically.
            </p>
            <Input
              type="number"
              value={editChainValue}
              onChange={(e) => setEditChainValue(e.target.value)}
              placeholder="e.g. 1101"
              onKeyDown={(e) => e.key === 'Enter' && handleEditChainSave()}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditChainRow(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleEditChainSave} disabled={editChainLoading}>
                {editChainLoading ? <Spinner size="sm" tone="current" className="mr-1.5" /> : null}
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Notes Modal */}
      <NotesModal
        key={notesRow ?? 'closed'}
        open={notesRow !== null}
        number={notesRow !== null ? rows[notesRow]?.devotion.number : undefined}
        initialValue={notesRow !== null ? (rows[notesRow]?.devotion.notes ?? '') : ''}
        onClose={() => setNotesRow(null)}
        onSave={saveNotes}
      />

      {/* Passage Picker Modal */}
      <PassagePickerModal
        open={passagePickerRow !== null}
        currentPassageId={passagePickerRow !== null ? rows[passagePickerRow]?.devotion.generatedPassageId : undefined}
        usedPassageIds={
          new Set(
            rows.flatMap((r, i) =>
              i !== passagePickerRow && r.devotion.generatedPassageId != null ? [r.devotion.generatedPassageId] : [],
            ),
          )
        }
        onClose={() => setPassagePickerRow(null)}
        onSelect={handlePassageSelect}
      />

      {/* Previous Tyler Devotion Picker */}
      <PreviousTylerPickerModal
        key={tylerPickerRow ?? 'closed'}
        open={tylerPickerRow !== null}
        rowDate={tylerPickerRow !== null ? rows[tylerPickerRow]?.devotion.date : undefined}
        usedNumbers={
          new Set(
            rows.flatMap((r, i) =>
              i !== tylerPickerRow && r.devotion.reusedFromNumber ? [r.devotion.reusedFromNumber] : [],
            ),
          )
        }
        onClose={() => setTylerPickerRow(null)}
        onSelect={handlePreviousTylerSelect}
      />

      {/* Devotion Detail Modal */}
      <Dialog open={!!devoDetail} onOpenChange={(open) => !open && setDevoDetail(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Devotion #{String(devoDetail?.number as number).padStart(3, '0')}</DialogTitle>
          </DialogHeader>
          {devoDetail && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div>
                <span className="text-muted-foreground">Date</span>
                <p className="font-medium">{devoDetail.date}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Type</span>
                <p className="font-medium capitalize">{devoDetail.devotionType}</p>
              </div>
              {devoDetail.guestSpeaker && (
                <div>
                  <span className="text-muted-foreground">Speaker</span>
                  <p className="font-medium">
                    {devoDetail.guestSpeaker}
                    {devoDetail.guestNumber ? ` #${devoDetail.guestNumber}` : ''}
                  </p>
                </div>
              )}
              {devoDetail.subcode && (
                <div>
                  <span className="text-muted-foreground">Subcode</span>
                  <p className="font-medium">{devoDetail.subcode}</p>
                </div>
              )}
              <div className="col-span-2">
                <span className="text-muted-foreground">Bible Reference</span>
                <p className="font-medium">{devoDetail.bibleReference || '—'}</p>
              </div>
              {devoDetail.songName && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">Song</span>
                  <p className="font-medium">{devoDetail.songName}</p>
                </div>
              )}
              {devoDetail.referencedDevotions && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">Referenced</span>
                  <p className="font-medium">
                    {(JSON.parse(devoDetail.referencedDevotions) as number[]).map((n, j) => (
                      <span key={n}>
                        {j > 0 && ', '}
                        <Button
                          variant="link"
                          size="inline"
                          type="button"
                          className="text-primary"
                          onClick={() => showDevoDetail(n)}
                        >
                          #{n}
                        </Button>
                      </span>
                    ))}
                  </p>
                </div>
              )}
              {devoDetail.notes && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">Notes</span>
                  <p className="font-medium">{devoDetail.notes}</p>
                </div>
              )}
              <div className="col-span-2 flex gap-3 pt-1">
                {(['produced', 'rendered', 'youtube', 'facebookInstagram', 'podcast'] as const).map((field) => {
                  const labels: Record<string, string> = {
                    produced: 'Produced',
                    rendered: 'Rendered',
                    youtube: 'YouTube',
                    facebookInstagram: 'FB/IG',
                    podcast: 'Podcast',
                  }
                  return (
                    <div key={field} className="flex items-center gap-1">
                      {devoDetail[field] ? (
                        <Check className="h-3.5 w-3.5 text-green-600" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
                      )}
                      <span className="text-xs">{labels[field]}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 cursor-pointer"
          onClick={() => setLightboxOpen(false)}
          onKeyDown={(e) => e.key === 'Escape' && setLightboxOpen(false)}
          tabIndex={0}
          ref={(el) => el?.focus()}
        >
          <button
            className="absolute top-4 right-4 text-white hover:text-white/80 cursor-pointer z-10"
            onClick={() => setLightboxOpen(false)}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          {imagePreview && (
            <div className="h-[95vh] w-[95vw]" onClick={(e) => e.stopPropagation()}>
              <ZoomableImage src={imagePreview} alt="Uploaded sheet" className="h-full w-full" />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
