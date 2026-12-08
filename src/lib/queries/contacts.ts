import {fetchDismissedContacts, fetchMacContacts} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Mac Contacts import query (docs/conventions/data-loading.md).

export const contactsQueries = {
  /** The Mac's contacts, each matched against People (new, exists, differs). */
  mac: () =>
    queryOptions({
      queryKey: queryKeys.macContacts,
      queryFn: fetchMacContacts,
    }),

  /** Contacts hidden from the import list. */
  dismissed: () =>
    queryOptions({
      queryKey: queryKeys.dismissedContacts,
      queryFn: fetchDismissedContacts,
    }),
}
