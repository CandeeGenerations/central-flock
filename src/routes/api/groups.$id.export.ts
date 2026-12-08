import {createFileRoute} from '@tanstack/react-router'

import {csvExportHandler, requireApiAccess} from './-api-route'

// GET /api/groups/:id/export: a group's members as a CSV download (exportGroupCSV in src/lib/api.ts).
// An unknown group answers 404 {error: 'Group not found'}, as Express did.
export const Route = createFileRoute('/api/groups/$id/export')({
  server: {
    middleware: [requireApiAccess],
    handlers: {
      GET: csvExportHandler(async ({id}) => {
        const {exportGroupCsv} = await import('../../../server/services/groups')
        return exportGroupCsv(Number(id))
      }),
    },
  },
})
