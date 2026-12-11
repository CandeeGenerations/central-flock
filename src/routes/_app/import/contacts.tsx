import {contactsQueries} from '@/lib/queries/contacts'
import {preloadQuery} from '@/lib/route-loaders'
import {ContactsImportPage} from '@/pages/contacts-import-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/import/contacts')({
  staticData: {pageName: 'Import from Contacts'},
  // Reading the Mac's contacts can take seconds, so the loader starts it without holding up the
  // navigation; the page shows its own spinner until it lands.
  loader: ({context}) => {
    void preloadQuery(context, contactsQueries.mac())
  },
  component: ContactsImportPage,
})
