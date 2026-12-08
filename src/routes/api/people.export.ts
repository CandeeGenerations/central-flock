import {createFileRoute} from '@tanstack/react-router'

import {csvExportHandler, requireApiAccess} from './-api-route'

// GET /api/people/export: everyone as a CSV download (exportPeopleCSV in src/lib/api.ts).
export const Route = createFileRoute('/api/people/export')({
  server: {
    middleware: [requireApiAccess],
    handlers: {
      GET: csvExportHandler(async () => {
        const {exportPeopleCsv} = await import('../../../server/services/people')
        return exportPeopleCsv()
      }),
    },
  },
})
