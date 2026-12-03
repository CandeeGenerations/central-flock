import {eq, inArray} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'
import {type MacContact, createContact, fetchContacts} from '../lib/mac-bridge.js'
import {e164ToDisplay, normalizePhoneNumber} from './csv-parser.js'

// Contacts: import people from the Mac's Contacts, and create Contacts from people. Everything that
// touches the Mac goes through mac-bridge.ts (in a sandbox, reads are empty and creates only log).
// /api/contacts (server/routes/contacts.ts) and the server functions
// (src/lib/server-fns/contacts.functions.ts) both call these.
//
// These endpoints never reported to Sentry: a failure is logged and answers 500 with a fixed
// message, which is what the page shows. A 500 HttpError keeps it that way under both.

export interface ImportContactInput {
  firstName: string
  lastName: string
  phoneNumber: string
  phoneDisplay: string
}

export interface DismissContactInput {
  contactId: string
  firstName?: string
  lastName?: string
}

interface PersonForMatch {
  id: number
  firstName: string | null
  lastName: string | null
  phoneNumber: string | null
}

// Run `fn`; on an unexpected error, log it as the route did and fail with `message` (a 500).
async function failingWith<T>(logLabel: string, message: string, fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof HttpError) throw error
    console.error(logLabel, error)
    throw new HttpError(500, message)
  }
}

/**
 * Match the Mac's contacts against people by phone number: `new` (no person has any of its numbers),
 * `exists` (same name) or `differs` (with the fields that differ). Dismissed contacts and contacts
 * without a phone number are left out.
 */
export function matchContacts(macContacts: MacContact[], dismissedIds: Set<string>, people: PersonForMatch[]) {
  // Filter out dismissed and contacts with no phones
  const activeContacts = macContacts.filter((c) => !dismissedIds.has(c.id) && c.phones.length > 0)

  const phoneMap = new Map(people.filter((p) => p.phoneNumber).map((p) => [p.phoneNumber!, p]))

  return activeContacts.map((contact) => {
    const normalizedPhones = contact.phones.map((p) => ({
      ...p,
      normalized: normalizePhoneNumber(p.value),
    }))

    // Find first matching phone
    const matchingPhone = normalizedPhones.find((p) => phoneMap.has(p.normalized))
    const existingPerson = matchingPhone ? phoneMap.get(matchingPhone.normalized) : undefined

    let matchStatus: 'new' | 'exists' | 'differs' = 'new'
    let differences: {field: string; contact: string; existing: string}[] | undefined

    if (existingPerson) {
      const nameMatches =
        (existingPerson.firstName || '') === contact.firstName && (existingPerson.lastName || '') === contact.lastName

      if (nameMatches) {
        matchStatus = 'exists'
      } else {
        matchStatus = 'differs'
        differences = []
        if ((existingPerson.firstName || '') !== contact.firstName) {
          differences.push({field: 'firstName', contact: contact.firstName, existing: existingPerson.firstName || ''})
        }
        if ((existingPerson.lastName || '') !== contact.lastName) {
          differences.push({field: 'lastName', contact: contact.lastName, existing: existingPerson.lastName || ''})
        }
      }
    }

    return {
      id: contact.id,
      firstName: contact.firstName,
      lastName: contact.lastName,
      phones: normalizedPhones,
      matchStatus,
      existingPersonId: existingPerson?.id,
      differences,
    }
  })
}

/** GET /api/contacts: the Mac's contacts with their match against people. */
export async function listMacContacts() {
  try {
    const macContacts = await fetchContacts()
    const dismissedIds = new Set(
      db
        .select()
        .from(schema.dismissedContacts)
        .all()
        .map((d) => d.contactId),
    )
    const existingPeople = db.select().from(schema.people).all()
    const results = matchContacts(macContacts, dismissedIds, existingPeople)
    return {contacts: results, total: results.length}
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('Error fetching contacts:', message)
    throw new HttpError(500, `Failed to fetch contacts: ${message}`)
  }
}

/** POST /api/contacts/import: create people from contacts, or update (or skip) those that exist. */
export function importContacts(contacts: ImportContactInput[], skipDuplicates = true) {
  return failingWith('Error importing contacts:', 'Failed to import contacts', () => {
    let created = 0
    let updated = 0
    let skipped = 0

    for (const contact of contacts) {
      const existing = db.select().from(schema.people).where(eq(schema.people.phoneNumber, contact.phoneNumber)).get()

      if (existing) {
        if (skipDuplicates) {
          skipped++
        } else {
          db.update(schema.people)
            .set({
              firstName: contact.firstName || existing.firstName,
              lastName: contact.lastName || existing.lastName,
              phoneDisplay: e164ToDisplay(contact.phoneNumber) || existing.phoneDisplay,
            })
            .where(eq(schema.people.id, existing.id))
            .run()
          updated++
        }
      } else {
        db.insert(schema.people)
          .values({
            firstName: contact.firstName || null,
            lastName: contact.lastName || null,
            phoneNumber: contact.phoneNumber,
            phoneDisplay: e164ToDisplay(contact.phoneNumber) || null,
            status: 'active',
          })
          .returning()
          .get()
        created++
      }
    }

    return {created, updated, skipped}
  })
}

/** POST /api/contacts/dismiss: hide contacts from the import list (a contact already hidden is skipped). */
export function dismissContacts(contacts: DismissContactInput[]) {
  return failingWith('Error dismissing contacts:', 'Failed to dismiss contacts', () => {
    let dismissed = 0
    for (const contact of contacts) {
      try {
        db.insert(schema.dismissedContacts)
          .values({
            contactId: contact.contactId,
            firstName: contact.firstName || null,
            lastName: contact.lastName || null,
          })
          .run()
        dismissed++
      } catch {
        // Ignore duplicates
      }
    }
    return {dismissed}
  })
}

/** GET /api/contacts/dismissed */
export function listDismissedContacts() {
  return failingWith('Error fetching dismissed contacts:', 'Failed to fetch dismissed contacts', () => {
    const dismissed = db.select().from(schema.dismissedContacts).all()
    return {contacts: dismissed, total: dismissed.length}
  })
}

/** DELETE /api/contacts/dismiss/:contactId */
export function undismissContact(contactId: string) {
  return failingWith('Error un-dismissing contact:', 'Failed to un-dismiss contact', () => {
    db.delete(schema.dismissedContacts).where(eq(schema.dismissedContacts.contactId, contactId)).run()
    return {success: true}
  })
}

/** POST /api/contacts/create: create one person in the Mac's Contacts. */
export function createMacContact(personId: number) {
  return failingWith('Error creating contact:', 'Failed to create contact', async () => {
    const person = db.select().from(schema.people).where(eq(schema.people.id, personId)).get()
    if (!person) throw notFound('Person not found')
    if (!person.phoneNumber) throw badRequest('Person has no phone number')

    await createContact(person.firstName || '', person.lastName || '', person.phoneNumber)
    return {success: true}
  })
}

/** POST /api/contacts/create-bulk: create several people in the Mac's Contacts, one result each. */
export function createMacContacts(personIds: number[]) {
  return failingWith('Error creating contacts:', 'Failed to create contacts', async () => {
    const people = db.select().from(schema.people).where(inArray(schema.people.id, personIds)).all()

    const results: {personId: number; success: boolean; error?: string}[] = []
    for (const person of people) {
      if (!person.phoneNumber) {
        results.push({personId: person.id, success: false, error: 'No phone number'})
        continue
      }
      try {
        await createContact(person.firstName || '', person.lastName || '', person.phoneNumber)
        results.push({personId: person.id, success: true})
      } catch (error) {
        results.push({
          personId: person.id,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    }

    return {
      total: people.length,
      success: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      results,
    }
  })
}
