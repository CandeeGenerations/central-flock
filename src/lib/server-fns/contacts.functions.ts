import {createServerFn} from '@tanstack/react-start'

import type {DismissContactInput, ImportContactInput} from '../../../server/services/contacts'
import {inputObject, stringField} from './validate'

// Contacts' server functions (docs/conventions/server-functions.md), the same as /api/contacts, which
// the legacy build still calls. The Mac is reached through mac-bridge.ts (its timeouts and messages
// unchanged); a failure reaches the page as the same message the route answered with.

export const getMacContactsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listMacContacts} = await import('../../../server/services/contacts')
  return listMacContacts()
})

export const importMacContactsFn = createServerFn({method: 'POST'})
  .validator((data: {contacts: ImportContactInput[]; skipDuplicates?: boolean}) => {
    const {contacts, skipDuplicates} = inputObject(data)
    return {contacts: contacts as ImportContactInput[], skipDuplicates: skipDuplicates as boolean | undefined}
  })
  .handler(async ({data}) => {
    const {importContacts} = await import('../../../server/services/contacts')
    return importContacts(data.contacts, data.skipDuplicates)
  })

export const dismissContactsFn = createServerFn({method: 'POST'})
  .validator((data: {contacts: DismissContactInput[]}) => ({
    contacts: inputObject(data).contacts as DismissContactInput[],
  }))
  .handler(async ({data}) => {
    const {dismissContacts} = await import('../../../server/services/contacts')
    return dismissContacts(data.contacts)
  })

export const getDismissedContactsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listDismissedContacts} = await import('../../../server/services/contacts')
  return listDismissedContacts()
})

export const undismissContactFn = createServerFn({method: 'POST'})
  .validator((data: {contactId: string}) => stringField(data, 'contactId'))
  .handler(async ({data}) => {
    const {undismissContact} = await import('../../../server/services/contacts')
    return undismissContact(data.contactId)
  })

export const createMacContactFn = createServerFn({method: 'POST'})
  .validator((data: {personId: number}) => ({personId: inputObject(data).personId as number}))
  .handler(async ({data}) => {
    const {createMacContact} = await import('../../../server/services/contacts')
    return createMacContact(data.personId)
  })

export const createMacContactsFn = createServerFn({method: 'POST'})
  .validator((data: {personIds: number[]}) => ({personIds: inputObject(data).personIds as number[]}))
  .handler(async ({data}) => {
    const {createMacContacts} = await import('../../../server/services/contacts')
    return createMacContacts(data.personIds)
  })
