import {viaServerFn} from '@/lib/server-fn'
import {
  applyMusicScanFn,
  createMusicScanFn,
  discardMusicScanFn,
  getMusicScanFn,
  getMusicScansFn,
  updateMusicScanFn,
} from '@/lib/server-fns/music-scans.functions'

import type {MusicScan, MusicScanListItem, ScanServicePatch, ScanSummary} from './music-scan-types'

const BASE_URL = '/api/schedules/music/scans'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${url}`, {
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    ...options,
  })
  if (res.status === 401) {
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const err = new Error(body.error || `Request failed: ${res.status}`) as Error & {weekId?: number}
    err.weekId = body.weekId
    throw err
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export const musicScanKeys = {
  all: ['music-scans'] as const,
  list: ['music-scans', 'list'] as const,
  detail: (id: number | string) => ['music-scans', 'detail', Number(id)] as const,
}

// Each call goes to its server function under Start (src/lib/server-fns/music-scans.functions.ts) and to
// /api/schedules/music/scans in the legacy build. Under Start an error carries only its message, not
// the `weekId` that request() above copies onto it (nothing reads it).

export const fetchMusicScans = () =>
  viaServerFn<MusicScanListItem[]>(
    () => getMusicScansFn(),
    () => request<MusicScanListItem[]>('/'),
  )

export const fetchMusicScan = (id: number) =>
  viaServerFn<MusicScan>(
    () => getMusicScanFn({data: {id}}),
    () => request<MusicScan>(`/${id}`),
  )

/** Photos as JPEG data URLs, already downscaled. Runs the AI read — takes ~20s. */
export const createMusicScan = (photos: string[]) =>
  viaServerFn<{id: number; weekStart: string | null; summary: ScanSummary}>(
    () => createMusicScanFn({data: {photos}}),
    () =>
      request<{id: number; weekStart: string | null; summary: ScanSummary}>('/', {
        method: 'POST',
        body: JSON.stringify({photos}),
      }),
  )

export const updateMusicScan = (id: number, services: ScanServicePatch[]) =>
  viaServerFn<MusicScan>(
    () => updateMusicScanFn({data: {id, body: {services}}}),
    () => request<MusicScan>(`/${id}`, {method: 'PATCH', body: JSON.stringify({services})}),
  )

export const applyMusicScan = (id: number) =>
  viaServerFn<{weekId: number}>(
    () => applyMusicScanFn({data: {id}}),
    () => request<{weekId: number}>(`/${id}/apply`, {method: 'POST'}),
  )

export const discardMusicScan = (id: number) =>
  viaServerFn<void>(
    () => discardMusicScanFn({data: {id}}),
    () => request<void>(`/${id}`, {method: 'DELETE'}),
  )

/**
 * Downscale a photo to fit `maxEdge` on its long side and re-encode as JPEG. Phone
 * photos are 12MP; the scan reads a 1600px page just as well and uploads in a
 * fraction of the time.
 */
export async function photoToDataUrl(file: File, maxEdge = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
