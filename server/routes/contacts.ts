import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type DismissContactInput,
  type ImportContactInput,
  createMacContact,
  createMacContacts,
  dismissContacts,
  importContacts,
  listDismissedContacts,
  listMacContacts,
  undismissContact,
} from '../services/contacts.js'

// The logic lives in server/services/contacts.ts, which the Contacts server functions call too. A
// failure answers 500 with the service's fixed message and is not reported to Sentry, as before.
export const contactsRouter = Router()

// GET /api/contacts - Fetch macOS contacts with match status
contactsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await listMacContacts())
  }),
)

// POST /api/contacts/import - Import selected contacts
contactsRouter.post(
  '/import',
  asyncHandler(async (req, res) => {
    const {contacts, skipDuplicates = true} = (req.body ?? {}) as {
      contacts: ImportContactInput[]
      skipDuplicates?: boolean
    }
    res.json(await importContacts(contacts, skipDuplicates))
  }),
)

// POST /api/contacts/dismiss - Dismiss contacts
contactsRouter.post(
  '/dismiss',
  asyncHandler(async (req, res) => {
    const {contacts} = (req.body ?? {}) as {contacts: DismissContactInput[]}
    res.json(await dismissContacts(contacts))
  }),
)

// GET /api/contacts/dismissed - List dismissed contacts
contactsRouter.get(
  '/dismissed',
  asyncHandler(async (_req, res) => {
    res.json(await listDismissedContacts())
  }),
)

// DELETE /api/contacts/dismiss/:contactId - Un-dismiss a contact
contactsRouter.delete(
  '/dismiss/:contactId',
  asyncHandler(async (req, res) => {
    res.json(await undismissContact(String(req.params.contactId)))
  }),
)

// POST /api/contacts/create - Create single contact in macOS Contacts
contactsRouter.post(
  '/create',
  asyncHandler(async (req, res) => {
    const {personId} = (req.body ?? {}) as {personId: number}
    res.json(await createMacContact(personId))
  }),
)

// POST /api/contacts/create-bulk - Create multiple contacts
contactsRouter.post(
  '/create-bulk',
  asyncHandler(async (req, res) => {
    const {personIds} = (req.body ?? {}) as {personIds: number[]}
    res.json(await createMacContacts(personIds))
  }),
)
