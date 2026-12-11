import {withForm} from '@/components/form/app-form'
import {Label} from '@/components/ui/label'
import type {Person} from '@/lib/api'
import {maskPhoneDisplay, phoneToE164} from '@/lib/utils'
import {useSelector} from '@tanstack/react-form'
import {z} from 'zod'

const optionalYear = z
  .string()
  .trim()
  .regex(/^(\d{4})?$/, 'Use a four-digit year')

/** Days in a month, Feb counted as 29 so a leap-day birthday is allowed without a year. */
function daysIn(month: number, year?: number): number {
  if (month === 2) return year && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 28 : 29
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** A month/day/year date that may be partly blank: a day needs a month, and has to exist in it. */
function checkDate(
  value: {month: string; day: string; year: string},
  ctx: z.RefinementCtx,
  path: {day: string; month: string},
) {
  const month = Number(value.month)
  const day = Number(value.day)
  if (value.day && !value.month) ctx.addIssue({code: 'custom', message: 'Pick a month for this day', path: [path.day]})
  if (month && day && day > daysIn(month, Number(value.year) || undefined))
    ctx.addIssue({code: 'custom', message: 'That day is not in the month', path: [path.day]})
}

export const personFormSchema = z
  .object({
    firstName: z.string(),
    lastName: z.string(),
    phoneDisplay: z.string().refine((v) => [0, 10].includes(v.replace(/\D/g, '').length), {
      message: 'Phone numbers have 10 digits',
    }),
    status: z.enum(['active', 'inactive', 'do_not_contact']),
    birthMonth: z.string(),
    birthDay: z.string(),
    birthYear: optionalYear,
    anniversaryMonth: z.string(),
    anniversaryDay: z.string(),
    anniversaryYear: optionalYear,
    notes: z.string(),
    displayFirstNameOnly: z.boolean(),
    isHispanic: z.boolean(),
    isPreacher: z.boolean(),
    /** Groups to join on create (Add Person's picker); the editor leaves it empty. */
    groupIds: z.array(z.number()),
  })
  .superRefine((v, ctx) => {
    if (!v.firstName.trim() && !v.lastName.trim() && !v.phoneDisplay.trim())
      ctx.addIssue({code: 'custom', message: 'Enter a name or a phone number', path: ['firstName']})
    checkDate({month: v.birthMonth, day: v.birthDay, year: v.birthYear}, ctx, {month: 'birthMonth', day: 'birthDay'})
    checkDate({month: v.anniversaryMonth, day: v.anniversaryDay, year: v.anniversaryYear}, ctx, {
      month: 'anniversaryMonth',
      day: 'anniversaryDay',
    })
  })

export type PersonFormValues = z.input<typeof personFormSchema>

const str = (n: number | null | undefined) => (n == null ? '' : String(n))
const num = (s: string) => (s.trim() ? Number(s) : null)

/** The form's values for a person, or a blank person. Numbers are held as the strings the inputs show. */
export function personFormValues(person?: Person): PersonFormValues {
  return {
    firstName: person?.firstName ?? '',
    lastName: person?.lastName ?? '',
    phoneDisplay: person?.phoneDisplay ?? (person?.phoneNumber ? maskPhoneDisplay(person.phoneNumber.slice(-10)) : ''),
    status: person?.status ?? 'active',
    birthMonth: str(person?.birthMonth),
    birthDay: str(person?.birthDay),
    birthYear: str(person?.birthYear),
    anniversaryMonth: str(person?.anniversaryMonth),
    anniversaryDay: str(person?.anniversaryDay),
    anniversaryYear: str(person?.anniversaryYear),
    notes: person?.notes ?? '',
    displayFirstNameOnly: person?.displayFirstNameOnly ?? false,
    isHispanic: person?.isHispanic ?? false,
    isPreacher: person?.isPreacher ?? false,
    groupIds: [],
  }
}

/**
 * The fields a person save sends, from validated form values. An update sends a cleared text field
 * as '': the server reads null there as "leave unchanged".
 */
export function personFromForm(v: PersonFormValues, mode: 'create' | 'update' = 'create'): Partial<Person> {
  const phone = v.phoneDisplay.trim()
  const text = (raw: string) => raw.trim() || (mode === 'update' ? '' : null)
  return {
    firstName: text(v.firstName),
    lastName: text(v.lastName),
    phoneNumber: phone ? phoneToE164(phone) : null,
    phoneDisplay: text(phone),
    status: v.status,
    birthMonth: num(v.birthMonth),
    birthDay: num(v.birthDay),
    birthYear: num(v.birthYear),
    anniversaryMonth: num(v.anniversaryMonth),
    anniversaryDay: num(v.anniversaryDay),
    anniversaryYear: num(v.anniversaryYear),
    notes: text(v.notes),
    displayFirstNameOnly: v.displayFirstNameOnly,
    isHispanic: v.isHispanic,
    isPreacher: v.isPreacher,
  }
}

const MONTHS = [
  {value: '', label: 'None'},
  ...Array.from({length: 12}, (_, i) => ({
    value: String(i + 1),
    label: new Date(2000, i).toLocaleString('default', {month: 'long'}),
  })),
]
const DAYS = [
  {value: '', label: 'None'},
  ...Array.from({length: 31}, (_, i) => ({value: String(i + 1), label: String(i + 1)})),
]

/**
 * The person fields shared by Add Person and the person page's editor. `full` adds what only the editor
 * shows: status, notes and the schedule flags.
 */
export const PersonFields = withForm({
  defaultValues: personFormValues(),
  validators: {onChange: personFormSchema},
  props: {full: false, layout: 'dialog' as 'dialog' | 'page'},
  render: function Render({form, full, layout}) {
    const phoneDisplay = useSelector(form.store, (s) => s.values.phoneDisplay)
    const pair = layout === 'page' ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-3'
    const gap = layout === 'page' ? 'gap-4' : 'gap-3'
    return (
      <div className={layout === 'page' ? 'space-y-4' : 'space-y-3'}>
        <div className={pair}>
          <form.AppField name="firstName">{(f) => <f.TextField label="First Name" />}</form.AppField>
          <form.AppField name="lastName">{(f) => <f.TextField label="Last Name" />}</form.AppField>
        </div>
        <div className={pair}>
          <form.AppField name="phoneDisplay">
            {(f) => (
              <f.TextField
                label="Phone Number"
                placeholder="(555) 123-4567"
                inputMode="tel"
                format={maskPhoneDisplay}
              />
            )}
          </form.AppField>
          <div>
            <Label>E.164 Format</Label>
            <p className="text-sm font-mono mt-1">{phoneToE164(phoneDisplay) || '—'}</p>
          </div>
        </div>
        {full ? (
          <form.AppField name="status">
            {(f) => (
              <f.SelectField
                label="Status"
                searchable={false}
                className="w-48"
                options={[
                  {value: 'active', label: 'Active'},
                  {value: 'inactive', label: 'Inactive'},
                  {value: 'do_not_contact', label: 'Do Not Contact'},
                ]}
              />
            )}
          </form.AppField>
        ) : null}
        <div className={`grid grid-cols-3 ${gap}`}>
          <form.AppField name="birthMonth">
            {(f) => <f.SelectField label="Birth Month" options={MONTHS} className="w-full" />}
          </form.AppField>
          <form.AppField name="birthDay">
            {(f) => <f.SelectField label="Birth Day" options={DAYS} className="w-full" />}
          </form.AppField>
          <form.AppField name="birthYear">
            {(f) => <f.TextField label="Birth Year" inputMode="numeric" placeholder="Optional" />}
          </form.AppField>
        </div>
        <div className={`grid grid-cols-3 ${gap}`}>
          <form.AppField name="anniversaryMonth">
            {(f) => <f.SelectField label="Anniversary Month" options={MONTHS} className="w-full" />}
          </form.AppField>
          <form.AppField name="anniversaryDay">
            {(f) => <f.SelectField label="Anniversary Day" options={DAYS} className="w-full" />}
          </form.AppField>
          <form.AppField name="anniversaryYear">
            {(f) => <f.TextField label="Anniversary Year" inputMode="numeric" placeholder="Optional" />}
          </form.AppField>
        </div>
        {full ? (
          <>
            <form.AppField name="notes">{(f) => <f.TextareaField label="Notes" rows={3} />}</form.AppField>
            <form.AppField name="displayFirstNameOnly">
              {(f) => <f.CheckboxField id="display-first-name-only" label="Show only first name on schedules" />}
            </form.AppField>
            <form.AppField name="isHispanic">
              {(f) => <f.CheckboxField id="is-hispanic" label="Hispanic (drives Fair Booth coverage)" />}
            </form.AppField>
            <form.AppField name="isPreacher">
              {(f) => <f.CheckboxField id="is-preacher" label="Preacher (offered as a sermon speaker)" />}
            </form.AppField>
          </>
        ) : null}
      </div>
    )
  },
})
