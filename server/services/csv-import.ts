import {eq} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {type ParsedPerson, parseCSV} from './csv-parser.js'

// CSV import: preview a file, then import the people it lists. Served by server/routes/import.ts
// (Express, the legacy entry) and, under TanStack Start, by the server functions in
// src/lib/server-fns/import.functions.ts. As the Express routes did, any failure is logged and
// answered with one message (400 for the preview, 500 for the import) and not sent to Sentry.

export interface ImportPreviewPerson extends ParsedPerson {
  isDuplicate: boolean
}

/** The preview of parsed people against the phone numbers already in the database. */
export function summarizeImport(parsed: ParsedPerson[], existingPhones: Set<string | null>) {
  const preview: ImportPreviewPerson[] = parsed.map((person) => ({
    ...person,
    isDuplicate: existingPhones.has(person.phoneNumber),
  }))

  const uniqueGroups = [...new Set(parsed.flatMap((p) => p.groups))].sort()

  return {
    people: preview,
    totalPeople: parsed.length,
    duplicates: preview.filter((p) => p.isDuplicate).length,
    uniqueGroups,
    groupCount: uniqueGroups.length,
  }
}

/** The body POST /api/import/preview reads. Unchecked, as Express took it: anything wrong is a 400. */
export interface ImportPreviewInput {
  csvData: string
}

/** POST /api/import/preview: parse the CSV and flag the phone numbers already in the database. */
export function previewImport(body: ImportPreviewInput) {
  try {
    const {csvData} = body
    const parsed = parseCSV(csvData)

    // Check for duplicates against existing database
    const existingPeople = db.select({phoneNumber: schema.people.phoneNumber}).from(schema.people).all()
    const existingPhones = new Set(existingPeople.map((p) => p.phoneNumber))

    return summarizeImport(parsed, existingPhones)
  } catch (error) {
    console.error('Error parsing CSV:', error)
    throw new HttpError(400, 'Failed to parse CSV')
  }
}

export interface ImportResult {
  peopleCreated: number
  peopleUpdated: number
  peopleSkipped: number
  groupsCreated: number
  membershipsCreated: number
}

/** The body POST /api/import/execute reads. Unchecked, as Express took it: anything wrong is a 500. */
export interface ImportExecuteInput {
  people: ParsedPerson[]
  skipDuplicates?: boolean
}

/**
 * POST /api/import/execute: creates the groups named, then each person (or skips or updates one whose
 * phone number exists), then their memberships.
 */
export function executeImport(body: ImportExecuteInput): ImportResult {
  try {
    const {people: importPeople, skipDuplicates = true} = body
    let peopleCreated = 0
    let peopleUpdated = 0
    let peopleSkipped = 0
    let groupsCreated = 0
    let membershipsCreated = 0

    // Collect all unique groups and ensure they exist
    const allGroups = [...new Set(importPeople.flatMap((p) => p.groups))]
    const groupMap = new Map<string, number>()

    for (const groupName of allGroups) {
      if (!groupName) continue
      const existing = db.select().from(schema.groups).where(eq(schema.groups.name, groupName)).get()
      if (existing) {
        groupMap.set(groupName, existing.id)
      } else {
        const newGroup = db.insert(schema.groups).values({name: groupName}).returning().get()
        groupMap.set(groupName, newGroup.id)
        groupsCreated++
      }
    }

    // Import people
    for (const person of importPeople) {
      const existing = db.select().from(schema.people).where(eq(schema.people.phoneNumber, person.phoneNumber)).get()

      let personId: number

      if (existing) {
        if (skipDuplicates) {
          peopleSkipped++
          personId = existing.id
        } else {
          // Update existing
          db.update(schema.people)
            .set({
              firstName: person.firstName || existing.firstName,
              lastName: person.lastName || existing.lastName,
              phoneDisplay: person.phoneDisplay || existing.phoneDisplay,
              status: person.status,
            })
            .where(eq(schema.people.id, existing.id))
            .run()
          peopleUpdated++
          personId = existing.id
        }
      } else {
        const newPerson = db
          .insert(schema.people)
          .values({
            firstName: person.firstName || null,
            lastName: person.lastName || null,
            phoneNumber: person.phoneNumber,
            phoneDisplay: person.phoneDisplay || null,
            status: person.status,
          })
          .returning()
          .get()
        peopleCreated++
        personId = newPerson.id
      }

      // Create group memberships
      for (const groupName of person.groups) {
        const groupId = groupMap.get(groupName)
        if (!groupId) continue

        try {
          db.insert(schema.peopleGroups).values({personId, groupId}).run()
          membershipsCreated++
        } catch {
          // Ignore duplicate membership errors
        }
      }
    }

    return {peopleCreated, peopleUpdated, peopleSkipped, groupsCreated, membershipsCreated}
  } catch (error) {
    console.error('Error executing import:', error)
    throw new HttpError(500, 'Failed to execute import')
  }
}
