import {sundaySchoolStatsQueries} from '@/lib/queries/sunday-school'
import {preloadQuery} from '@/lib/route-loaders'
import {SundaySchoolStatsPage} from '@/pages/sunday-school-stats/stats-page'
import {createFileRoute} from '@tanstack/react-router'

const pad2 = (n: number) => String(n).padStart(2, '0')

export const Route = createFileRoute('/_app/sunday-school/stats')({
  staticData: {pageName: 'Sunday School Stats'},
  // The department filter, the summary tiles and the chart as the page opens: every department,
  // the total, from 1 January to today (the page's defaults).
  loader: ({context}) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
    return Promise.all([
      preloadQuery(context, sundaySchoolStatsQueries.departments(true)),
      preloadQuery(context, sundaySchoolStatsQueries.summary('all')),
      preloadQuery(context, sundaySchoolStatsQueries.series('total', 'all', `${d.getFullYear()}-01-01`, today)),
    ])
  },
  component: SundaySchoolStatsPage,
})
