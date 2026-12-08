import {SundaySchoolDepartmentsSection} from '@/pages/sunday-school-stats/departments-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/attendance/settings/departments')({
  component: SundaySchoolDepartmentsSection,
})
