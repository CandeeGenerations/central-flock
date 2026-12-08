import {type Stats, createReadStream} from 'node:fs'
import {stat} from 'node:fs/promises'
import path from 'node:path'
import {Readable} from 'node:stream'

import {UPLOADS_DIR, UPLOADS_URL_PREFIX} from '../lib/uploads.js'

// GET /uploads/* (src/routes/uploads/$.ts): uploaded media (scan images, nursery logos, special-music
// sheets, Events Story videos) from UPLOADS_DIR. Public, as express.static served it: pages and
// exports embed these URLs directly. Answers as express.static did for what the app uses: the file
// with its Content-Type, ETag and Last-Modified, 304 for a matching conditional request, and a 404
// for anything that isn't a file inside the folder (dotfiles included). Loaded with a dynamic import.

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.heic': 'image/heic',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function notFound(): Response {
  return new Response('Not Found', {status: 404, headers: {'Content-Type': 'text/plain; charset=utf-8'}})
}

/** The file a /uploads URL names, or null if it would leave the folder or names a dotfile. */
export function resolveUpload(pathname: string, root = UPLOADS_DIR): string | null {
  if (!pathname.startsWith(UPLOADS_URL_PREFIX + '/')) return null
  let relative: string
  try {
    relative = decodeURIComponent(pathname.slice(UPLOADS_URL_PREFIX.length + 1))
  } catch {
    return null
  }
  if (relative.includes('\0')) return null
  const segments = relative.split(/[\\/]/)
  if (segments.some((s) => s === '..' || s.startsWith('.'))) return null
  const base = path.resolve(root)
  const file = path.resolve(base, relative)
  return file.startsWith(base + path.sep) ? file : null
}

// The weak ETag express.static sends (the `etag` package's stat tag): size and mtime in hex.
function etagFor(stats: Stats): string {
  return `W/"${stats.size.toString(16)}-${Math.floor(stats.mtimeMs).toString(16)}"`
}

function notModified(request: Request, etag: string, lastModified: Date): boolean {
  const ifNoneMatch = request.headers.get('if-none-match')
  if (ifNoneMatch) return ifNoneMatch.split(',').some((tag) => tag.trim() === etag || tag.trim() === '*')
  const ifModifiedSince = request.headers.get('if-modified-since')
  if (!ifModifiedSince) return false
  const since = Date.parse(ifModifiedSince)
  return !Number.isNaN(since) && Math.floor(lastModified.getTime() / 1000) <= Math.floor(since / 1000)
}

export async function serveUpload(request: Request): Promise<Response> {
  const file = resolveUpload(new URL(request.url).pathname)
  if (!file) return notFound()
  let stats: Stats
  try {
    stats = await stat(file)
  } catch {
    return notFound()
  }
  if (!stats.isFile()) return notFound()

  const etag = etagFor(stats)
  const headers = new Headers({
    'Accept-Ranges': 'none',
    'Cache-Control': 'public, max-age=0',
    'Last-Modified': stats.mtime.toUTCString(),
    ETag: etag,
    'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': String(stats.size),
  })
  if (notModified(request, etag, stats.mtime)) {
    headers.delete('Content-Length')
    return new Response(null, {status: 304, headers})
  }
  if (request.method === 'HEAD') return new Response(null, {status: 200, headers})
  const body = Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>
  return new Response(body, {status: 200, headers})
}
