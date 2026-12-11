import {signInQueries} from '@/lib/queries/sign-in'
import {preloadQuery} from '@/lib/route-loaders'
import {SignInSettingsSection} from '@/pages/settings/sign-in-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/settings/sign-in')({
  staticData: {pageName: 'Settings · Sign-in'},
  codeSplitGroupings: [],
  loader: ({context}) => preloadQuery(context, signInQueries.overview()),
  component: SignInSettingsSection,
})
