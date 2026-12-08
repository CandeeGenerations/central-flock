import {createFileRoute} from '@tanstack/react-router'

// GET /uploads/*: uploaded media from UPLOADS_DIR (server/start/uploads.ts). Public, as before.
const serve = async ({request}: {request: Request}) =>
  (await import('../../../server/start/uploads')).serveUpload(request)

export const Route = createFileRoute('/uploads/$')({
  server: {handlers: {GET: serve, HEAD: serve}},
})
