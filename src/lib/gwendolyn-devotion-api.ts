import {viaServerFn} from '@/lib/server-fn'
import {
  checkGwendolynBlocksFn,
  createGwendolynDevotionalFn,
  deleteGwendolynDevotionalFn,
  getGwendolynDevotionalById,
  getGwendolynDevotionalsPage,
  parseGwendolynDevotionalFn,
  regenerateGwendolynHashtagsFn,
  scheduleGwendolynMessageFn,
  updateGwendolynDevotionalFn,
  updateGwendolynStatusFn,
} from '@/lib/server-fns/gwendolyn-devotions.functions'

// Gwendolyn's devotionals' API. Under TanStack Start each call is a server function
// (src/lib/server-fns/gwendolyn-devotions.functions.ts); the legacy build calls /api/gwendolyn-devotions.

const BASE_URL = '/api'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${url}`, {
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    ...options,
  })
  if (res.status === 401 && !url.startsWith('/auth/')) {
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `Request failed: ${res.status}`)
  }
  return res.json()
}

// The values a query string would carry: set ones only, as text, as buildQueryString sends them.
function queryParams(params?: Record<string, string | number | undefined>): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
}

function buildQueryString(params?: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams(queryParams(params)).toString()
  return qs ? `?${qs}` : ''
}

export type FindingKind =
  | 'missing_reference'
  | 'invalid_reference'
  | 'wrong_reference'
  | 'out_of_range'
  | 'wording_differs'
  | 'not_found'
  | 'reference_format'

export interface Dismissal {
  kind: FindingKind
  basis: string
}

export type DevotionalBlock =
  {type: 'point'; text: string} | {type: 'scripture'; text: string; reference: string; dismissals?: Dismissal[]}

// Scripture Check — see CONTEXT.md. Findings are derived server-side and never stored.
export interface ScriptureFinding {
  kind: FindingKind
  message: string
  basis: string
  fix?: {reference?: string; text?: string}
  candidates?: {reference: string; text: string}[]
  diff?: {op: 'same' | 'del' | 'ins' | 'gap'; word: string}[]
  aiNote?: string
  dismissed?: boolean
}

export interface BlockCheck {
  findings: ScriptureFinding[]
  passage?: {reference: string; text: string}
  aiChecked?: boolean
}

export function isDismissedBy(dismissals: Dismissal[] | undefined, f: ScriptureFinding): boolean {
  return !!dismissals?.some((d) => d.kind === f.kind && d.basis === f.basis)
}

export function countOpenFindings(check: BlockCheck | undefined | null, dismissals?: Dismissal[]): number {
  if (!check) return 0
  return check.findings.filter((f) => !isDismissedBy(dismissals, f)).length
}

export type GwendolynStatus = 'received' | 'producing' | 'waiting_for_approval' | 'ready_to_upload' | 'done'

export interface GwendolynDevotional {
  id: number
  date: string
  title: string
  blocks: DevotionalBlock[]
  hashtags: string
  rawInput?: string | null
  status: GwendolynStatus
  createdAt: string
  updatedAt: string
  // Present on the detail response (index-aligned with blocks; null for points)
  checks?: (BlockCheck | null)[]
  correctionNote?: string | null
  // Present on list rows
  openFindings?: number
}

export interface GwendolynListResponse {
  data: GwendolynDevotional[]
  total: number
  page: number
  limit: number
}

export interface ParseResult {
  title: string
  date: string
  blocks: DevotionalBlock[]
  hashtags: string
  rawInput: string
  checks: (BlockCheck | null)[]
  warning?: string
}

export function fetchGwendolynDevotionals(params?: {
  search?: string
  status?: string
  page?: number
  limit?: number | 'all'
  sort?: string
  sortDir?: string
}): Promise<GwendolynListResponse> {
  return viaServerFn<GwendolynListResponse>(
    () => getGwendolynDevotionalsPage({data: queryParams(params)}),
    () => request<GwendolynListResponse>(`/gwendolyn-devotions${buildQueryString(params)}`),
  )
}

export function fetchGwendolynDevotional(id: number): Promise<GwendolynDevotional> {
  return viaServerFn<GwendolynDevotional>(
    () => getGwendolynDevotionalById({data: {id}}),
    () => request<GwendolynDevotional>(`/gwendolyn-devotions/${id}`),
  )
}

export function parseGwendolynDevotional(rawText: string): Promise<ParseResult> {
  return viaServerFn<ParseResult>(
    () => parseGwendolynDevotionalFn({data: {rawText}}),
    () =>
      request<ParseResult>('/gwendolyn-devotions/parse', {
        method: 'POST',
        body: JSON.stringify({rawText}),
      }),
  )
}

// Each block carries its lead-in (the point before it), which may name the reference
export function checkGwendolynBlocks(
  blocks: (DevotionalBlock & {leadIn?: string})[],
  ai = false,
): Promise<{checks: (BlockCheck | null)[]}> {
  return viaServerFn<{checks: (BlockCheck | null)[]}>(
    () => checkGwendolynBlocksFn({data: {blocks, ai}}),
    () => request('/gwendolyn-devotions/check', {method: 'POST', body: JSON.stringify({blocks, ai})}),
  )
}

export type GwendolynDevotionalInput = Pick<GwendolynDevotional, 'title' | 'date' | 'blocks' | 'hashtags' | 'status'>

export function createGwendolynDevotional(
  data: GwendolynDevotionalInput & {rawInput?: string | null},
): Promise<GwendolynDevotional> {
  return viaServerFn<GwendolynDevotional>(
    () => createGwendolynDevotionalFn({data: {...data}}),
    () =>
      request<GwendolynDevotional>('/gwendolyn-devotions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function updateGwendolynDevotional(
  id: number,
  data: Partial<GwendolynDevotionalInput>,
): Promise<GwendolynDevotional> {
  return viaServerFn<GwendolynDevotional>(
    () => updateGwendolynDevotionalFn({data: {id, data: {...data}}}),
    () =>
      request<GwendolynDevotional>(`/gwendolyn-devotions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function updateGwendolynStatus(id: number, status: GwendolynStatus): Promise<GwendolynDevotional> {
  return viaServerFn<GwendolynDevotional>(
    () => updateGwendolynStatusFn({data: {id, status}}),
    () =>
      request<GwendolynDevotional>(`/gwendolyn-devotions/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({status}),
      }),
  )
}

export function regenerateGwendolynHashtags(id: number): Promise<{hashtags: string}> {
  return viaServerFn<{hashtags: string}>(
    () => regenerateGwendolynHashtagsFn({data: {id}}),
    () => request<{hashtags: string}>(`/gwendolyn-devotions/${id}/regenerate-hashtags`, {method: 'POST'}),
  )
}

export function deleteGwendolynDevotional(id: number): Promise<void> {
  return viaServerFn<void>(
    async () => void (await deleteGwendolynDevotionalFn({data: {id}})),
    () => request<void>(`/gwendolyn-devotions/${id}`, {method: 'DELETE'}),
  )
}

export function scheduleGwendolynMessage(
  id: number,
  data: {scheduledAt: string; content?: string},
): Promise<{messageId: number; url: string; scheduledAt: string}> {
  return viaServerFn<{messageId: number; url: string; scheduledAt: string}>(
    () => scheduleGwendolynMessageFn({data: {id, ...data}}),
    () => request(`/gwendolyn-devotions/${id}/schedule-message`, {method: 'POST', body: JSON.stringify(data)}),
  )
}

// Copy builders

// Per-block copy (single verse): quote then blank line then reference
export function buildBlockText(block: DevotionalBlock): string {
  if (block.type === 'point') return block.text
  const ref = block.reference?.trim()
  return ref ? `"${block.text}"\n\n${ref}` : `"${block.text}"`
}

// Inline variant used inside full-post copy: quote + reference on same line
function buildBlockTextInline(block: DevotionalBlock): string {
  if (block.type === 'point') return block.text
  const ref = block.reference?.trim()
  return ref ? `"${block.text}" ${ref}` : `"${block.text}"`
}

export function buildCopyHashtags(d: GwendolynDevotional): string {
  const fixed = ['#Faith', '#God', '#Prayer']
  const raw = d.hashtags.trim()
  const aiTags = raw ? raw.split(/\s+/).filter((t) => !fixed.some((f) => f.toLowerCase() === t.toLowerCase())) : []
  return [...fixed, ...aiTags].join(' ')
}

export function buildCopyTitle(d: GwendolynDevotional): string {
  return d.title.trim()
}

export function buildCopyContent(d: GwendolynDevotional): string {
  const blockTexts = d.blocks.map((b) => buildBlockTextInline(b)).join('\n\n')
  return `${blockTexts}\n\n— Passing the truth along\n\n${buildCopyHashtags(d)}`
}
