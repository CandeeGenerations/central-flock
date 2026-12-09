import {z} from 'zod'

/**
 * Back from a provider's sign-in page (server/lib/mcp-client/oauth.ts):
 * /settings/connections?connection=canva[&connectionError=access_denied]. ConnectionsCard shows a
 * toast and clears both. Coerced, so an error that looks like a number or a boolean stays a string.
 */
export const connectionReturnSearch = z.object({
  connection: z.coerce.string<string>().optional().catch(undefined),
  connectionError: z.coerce.string<string>().optional().catch(undefined),
})
