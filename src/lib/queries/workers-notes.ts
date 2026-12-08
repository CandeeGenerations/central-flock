import {
  fetchBettyLukensStories,
  fetchWorkersNotesEdition,
  fetchWorkersNotesEditions,
  fetchYearlyThemes,
  searchHymns,
  workersNotesKeys,
} from '@/lib/workers-notes-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Workers' Notes query (docs/conventions/data-loading.md). Every key
// comes from workersNotesKeys and starts with workersNotesKeys.all, so invalidating that after a
// save refreshes the list, the open edition, themes, stories and the palette's index.

export const workersNotesQueries = {
  /** Edition summaries; the palette's Workers' Notes index shares this entry. */
  list: () =>
    queryOptions({
      queryKey: workersNotesKeys.list,
      queryFn: fetchWorkersNotesEditions,
    }),

  /** One edition. The id may be a route param string or a number. */
  detail: (editionId: number | string) =>
    queryOptions({
      queryKey: workersNotesKeys.detail(editionId),
      queryFn: () => fetchWorkersNotesEdition(Number(editionId)),
    }),

  themes: () =>
    queryOptions({
      queryKey: workersNotesKeys.themes,
      queryFn: fetchYearlyThemes,
    }),

  stories: () =>
    queryOptions({
      queryKey: workersNotesKeys.stories,
      queryFn: fetchBettyLukensStories,
    }),

  /** Hymn search for the month editor. */
  hymns: (q: string) =>
    queryOptions({
      queryKey: workersNotesKeys.hymns(q),
      queryFn: () => searchHymns(q),
    }),
}
