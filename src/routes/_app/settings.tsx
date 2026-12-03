import {settingsQueries} from '@/lib/queries/settings'
import {preloadQuery} from '@/lib/route-loaders'
import {SettingsPage} from '@/pages/settings-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/settings')({
  validateSearch: z.object({
    // Back from a provider's sign-in page (server/lib/mcp-client/oauth.ts):
    // /settings?connection=canva[&connectionError=access_denied]. ConnectionsCard shows a toast and
    // clears both. Coerced, so an error that looks like a number or a boolean stays a string.
    connection: z.coerce.string<string>().optional().catch(undefined),
    connectionError: z.coerce.string<string>().optional().catch(undefined),
  }),
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  loader: ({context}) => preloadQuery(context, settingsQueries.all()),
  component: SettingsPage,
})
