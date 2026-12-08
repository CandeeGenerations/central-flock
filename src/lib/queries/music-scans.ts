import {fetchMusicScan, fetchMusicScans, musicScanKeys} from '@/lib/music-scan-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per music scan query (docs/conventions/data-loading.md). Every key
// comes from musicScanKeys and starts with musicScanKeys.all.

export const musicScanQueries = {
  /** Pending scans; the palette's Music Scans index shares this entry. */
  list: () =>
    queryOptions({
      queryKey: musicScanKeys.list,
      queryFn: fetchMusicScans,
    }),

  detail: (scanId: number | string) =>
    queryOptions({
      queryKey: musicScanKeys.detail(scanId),
      queryFn: () => fetchMusicScan(Number(scanId)),
    }),
}
