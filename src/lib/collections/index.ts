import {type Group, type Person, deleteGroup, deletePerson, fetchGroups, fetchPeople, updatePerson} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryCollectionOptions} from '@tanstack/query-db-collection'
import {createCollection} from '@tanstack/react-db'
import {type QueryClient, useQueryClient} from '@tanstack/react-query'

// Phase 8 pilot (plans/tanstack-migration.md): People and Groups as TanStack DB collections, loaded
// whole through TanStack Query and edited optimistically. Their keys sit under queryKeys.people and
// queryKeys.groups, so every invalidation the rest of the app already does refreshes them too.
// See docs/conventions/db-collections.md.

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

  return {people, groups}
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

/** The People and Groups collections for the app's QueryClient. */
export function useCollections(): Collections {
  return collectionsFor(useQueryClient())
}
