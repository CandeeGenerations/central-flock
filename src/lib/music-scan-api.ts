import {
  applyMusicScanFn,
  createMusicScanFn,
  discardMusicScanFn,
  getMusicScanFn,
  getMusicScansFn,
  updateMusicScanFn,
} from '@/lib/server-fns/music-scans.functions'

import type {ScanServicePatch} from './music-scan-types'

export const musicScanKeys = {
  all: ['music-scans'] as const,
  list: ['music-scans', 'list'] as const,
  detail: (id: number | string) => ['music-scans', 'detail', Number(id)] as const,
}

// Each call is a server function (src/lib/server-fns/music-scans.functions.ts). An error carries only
// its message, not the `weekId` that /api sent with a 409 (nothing reads it).

export const fetchMusicScans = () => getMusicScansFn()

export const fetchMusicScan = (id: number) => getMusicScanFn({data: {id}})

/** Photos as JPEG data URLs, already downscaled. Runs the AI read — takes ~20s. */
export const createMusicScan = (photos: string[]) => createMusicScanFn({data: {photos}})

export const updateMusicScan = (id: number, services: ScanServicePatch[]) =>
  updateMusicScanFn({data: {id, body: {services}}})

export const applyMusicScan = (id: number) => applyMusicScanFn({data: {id}})

export const discardMusicScan = (id: number) => discardMusicScanFn({data: {id}})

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
