import {type Group, type Person, deleteGroup, deletePerson, fetchGroups, fetchPeople, updatePerson} from '@/lib/api'
import {type Pin, addPin, fetchPins, removePin, renamePin, reorderPins} from '@/lib/pins-api'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {queryKeys} from '@/lib/query-keys'
import {type RsvpEntry, bulkUpdateRsvpEntries, updateRsvpEntry} from '@/lib/rsvp-api'
import {queryCollectionOptions} from '@tanstack/query-db-collection'
import {createCollection} from '@tanstack/react-db'
import {type QueryClient, useQueryClient} from '@tanstack/react-query'

// TanStack DB collections (plans/tanstack-migration.md, Phase 8), loaded whole through TanStack Query
// and edited optimistically. Each key sits under its section's queryKeys entry, so every invalidation
// the rest of the app already does refreshes the collection too. See docs/conventions/db-collections.md.

/** Every person; a church's contact list is small enough to keep whole on the client. */
const ALL = 100_000

/** Refetch a section's other queries, not the collection that just refetched itself. */
const others = (self: readonly unknown[]) => ({
  queryKey: self.slice(0, -1),
  predicate: (q: {queryKey: readonly unknown[]}) =>
    q.queryKey.length !== self.length || q.queryKey.some((part, i) => part !== self[i]),
})

const PEOPLE_KEY = [...queryKeys.people, 'collection'] as const
const GROUPS_KEY = [...queryKeys.groups, 'collection'] as const
const PINS_KEY = [...queryKeys.pins, 'collection'] as const

function makeCollections(queryClient: QueryClient) {
  const people = createCollection(
    queryCollectionOptions({
      id: 'people',
      queryKey: PEOPLE_KEY,
      queryFn: async () => (await fetchPeople({limit: ALL})).data as Person[],
      queryClient,
      getKey: (person: Person) => person.id,
      // A handler confirms its change with a refetch before it settles; until then the edit shows
      // optimistically, and a failure rolls it back.
      onUpdate: async ({transaction, collection}) => {
        await Promise.all(transaction.mutations.map((m) => updatePerson(m.key as number, m.changes)))
        await collection.utils.refetch()
        // The detail pages and pickers read the same people.
        void queryClient.invalidateQueries(others(PEOPLE_KEY))
      },
      onDelete: async ({transaction, collection}) => {
        await Promise.all(transaction.mutations.map((m) => deletePerson(m.key as number)))
        await collection.utils.refetch()
        // Groups show member counts: refresh all of them, the Groups collection included.
        void queryClient.invalidateQueries({queryKey: queryKeys.groups})
        void queryClient.invalidateQueries(others(PEOPLE_KEY))
      },
    }),
  )

  const groups = createCollection(
    queryCollectionOptions({
      id: 'groups',
      queryKey: GROUPS_KEY,
      queryFn: async () => (await fetchGroups()) as Group[],
      queryClient,
      getKey: (group: Group) => group.id,
      onDelete: async ({transaction, collection}) => {
        await Promise.all(transaction.mutations.map((m) => deleteGroup(m.key as number)))
        await collection.utils.refetch()
        // People rows list their groups: refresh all of them, the People collection included.
        void queryClient.invalidateQueries({queryKey: queryKeys.people})
        void queryClient.invalidateQueries(others(GROUPS_KEY))
      },
    }),
  )

  // Home's Pins (ADR 0048), read by the grid, the top bar's pin toggle and Cmd+K. A reorder rewrites
  // every moved Pin's position in one transaction, saved as one call with the new order.
  const pins = createCollection(
    queryCollectionOptions({
      id: 'pins',
      queryKey: PINS_KEY,
      queryFn: fetchPins,
      queryClient,
      getKey: (pin: Pin) => pin.id,
      onInsert: async ({transaction, collection}) => {
        await Promise.all(transaction.mutations.map((m) => addPin(m.modified.path, m.modified.label)))
        await collection.utils.refetch()
      },
      onUpdate: async ({transaction, collection}) => {
        if (transaction.mutations.some((m) => 'position' in m.changes)) {
          const order = [...collection.toArray].sort((a, b) => a.position - b.position).map((pin) => pin.id)
          await reorderPins(order)
        }
        await Promise.all(
          transaction.mutations
            .filter((m) => m.changes.label !== undefined)
            .map((m) => renamePin(m.key as number, m.modified.label)),
        )
        await collection.utils.refetch()
      },
      onDelete: async ({transaction, collection}) => {
        await Promise.all(transaction.mutations.map((m) => removePin(m.key as number)))
        await collection.utils.refetch()
      },
    }),
  )

  // One RSVP list's entries, a collection per list. It reads through the list's own query, so the
  // page header and the entries come from one request, and invalidating queryKeys.rsvpList(id)
  // refreshes both.
  const rsvpEntriesByList = new Map<number, ReturnType<typeof makeRsvpEntries>>()
  const makeRsvpEntries = (listId: number) => {
    const key = [...queryKeys.rsvpList(listId), 'collection'] as const
    // The list summaries count entries by status; the composer's context counts who is on the list.
    const refreshOthers = () => {
      void queryClient.invalidateQueries(others(key))
      void queryClient.invalidateQueries({queryKey: queryKeys.rsvpLists()})
      void queryClient.invalidateQueries({queryKey: queryKeys.rsvpListContext(listId)})
    }
    return createCollection(
      queryCollectionOptions({
        id: `rsvp-entries-${listId}`,
        queryKey: key,
        queryFn: async () => (await queryClient.fetchQuery({...rsvpQueries.detail(listId), staleTime: 0})).entries,
        queryClient,
        getKey: (entry: RsvpEntry) => entry.id,
        onUpdate: async ({transaction, collection}) => {
          const statuses = new Set(transaction.mutations.map((m) => m.changes.status))
          // A status change may also fill in a blank headcount; the server does that on its own.
          const statusOnly = transaction.mutations.every((m) =>
            Object.keys(m.changes).every((field) => field === 'status' || field === 'headcount'),
          )
          // An entry that already had the status changes only its headcount, so it has no status to send.
          if (transaction.mutations.length > 1 && statusOnly && statuses.size === 1 && !statuses.has(undefined)) {
            // A bulk status change from the selection bar is one call.
            const [status] = statuses
            await bulkUpdateRsvpEntries(
              transaction.mutations.map((m) => m.key as number),
              {status},
            )
          } else {
            await Promise.all(
              transaction.mutations.map((m) =>
                updateRsvpEntry(m.key as number, {
                  status: m.changes.status,
                  headcount: m.changes.headcount,
                  note: m.changes.note,
                }),
              ),
            )
          }
          await collection.utils.refetch()
          refreshOthers()
        },
        onDelete: async ({transaction, collection}) => {
          await bulkUpdateRsvpEntries(
            transaction.mutations.map((m) => m.key as number),
            {removeFromList: true},
          )
          await collection.utils.refetch()
          refreshOthers()
          // The removed people can be added again.
          void queryClient.invalidateQueries({queryKey: queryKeys.rsvpNonEntries(listId)})
        },
      }),
    )
  }
  const rsvpEntries = (listId: number) => {
    let found = rsvpEntriesByList.get(listId)
    if (!found) {
      found = makeRsvpEntries(listId)
      rsvpEntriesByList.set(listId, found)
    }
    return found
  }

  return {people, groups, pins, rsvpEntries}
}

type Collections = ReturnType<typeof makeCollections>

// One set per QueryClient (the router makes one), so a collection never outlives its cache.
const byClient = new WeakMap<QueryClient, Collections>()

export function collectionsFor(queryClient: QueryClient): Collections {
  let found = byClient.get(queryClient)
  if (!found) {
    found = makeCollections(queryClient)
    byClient.set(queryClient, found)
  }
  return found
}

/** The app's collections for its QueryClient. */
export function useCollections(): Collections {
  return collectionsFor(useQueryClient())
}
