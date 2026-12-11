import {FillAmericaHouseholdsSection} from '@/pages/fill-america/households-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/attendance/settings/households')({
  staticData: {pageName: 'Ministry Stats Settings · Households'},
  component: FillAmericaHouseholdsSection,
})
