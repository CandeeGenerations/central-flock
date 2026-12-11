import {GwendolynNewPage} from '@/pages/devotions/gwendolyn-new-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/gwendolyn/new')({
  staticData: {pageName: 'New Gwendolyn Devotional'},
  component: GwendolynNewPage,
})
