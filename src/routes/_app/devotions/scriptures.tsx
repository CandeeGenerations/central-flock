import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionScripturesPage} from '@/pages/devotions/devotion-scriptures-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/scriptures')({
  staticData: {pageName: 'Scriptures'},
  loader: ({context}) => preloadQuery(context, devotionsQueries.scriptureDuplicates()),
  component: DevotionScripturesPage,
})
