import {draftsQueries} from '@/lib/queries/drafts'
import {groupsQueries} from '@/lib/queries/groups'
import {messagesQueries} from '@/lib/queries/messages'
import {templatesQueries} from '@/lib/queries/templates'
import {preloadQuery} from '@/lib/route-loaders'
import {MessageComposeRoute} from '@/pages/message-compose-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

// A record id: `?draftId=12` arrives as the number 12; a quoted `?draftId="12"` is coerced too.
const recordId = () => z.coerce.number<number>().int().positive().optional().catch(undefined)

export const Route = createFileRoute('/_app/messages/compose')({
  staticData: {
    pageName: 'Compose Message',
    searchPageNames: {editMessageId: 'Edit Scheduled Message', prayerRequest: 'Prayer Request'},
  },
  validateSearch: z.object({
    /** Open a saved draft. */
    draftId: recordId(),
    /** Edit a scheduled message. */
    editMessageId: recordId(),
    /** ?prayerRequest=1 starts a Prayer Request (PRAYER_REQUEST_HREF, the shortcut's link). */
    prayerRequest: z.literal(1).optional().catch(undefined),
    /** Preselect a group (Send Message on a group). */
    groupId: recordId(),
    /** Preselect one person (Send Message on a person). */
    recipientId: recordId(),
    /** Preselect several people: a comma-separated id list, or a single id (which arrives as a number). */
    personIds: z.union([z.string(), z.number()]).optional().catch(undefined),
  }),
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  loaderDeps: ({search}) => ({draftId: search.draftId, editMessageId: search.editMessageId}),
  // The group and template pickers, and the draft or scheduled message the form opens with.
  loader: ({context, deps}) =>
    Promise.all([
      preloadQuery(context, groupsQueries.list()),
      preloadQuery(context, templatesQueries.list()),
      deps.draftId ? preloadQuery(context, draftsQueries.detail(deps.draftId)) : undefined,
      deps.editMessageId ? preloadQuery(context, messagesQueries.detail(deps.editMessageId)) : undefined,
    ]),
  component: MessageComposeRoute,
})
