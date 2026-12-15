import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {DatePicker, DateTimePicker} from '@/components/ui/date-time-picker'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {MultiSelect} from '@/components/ui/multi-select'
import {PersonPicker} from '@/components/ui/person-picker'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {Textarea} from '@/components/ui/textarea'
import {TimePicker} from '@/components/ui/time-picker'
import {useSelector} from '@tanstack/react-form'
import type * as React from 'react'

import {errorText} from './error-text'
import {useFieldContext, useFormContext} from './form-context'

/**
 * The field's first error, once the person has left the field or tried to submit. Shown under the
 * control and tied to it with aria-describedby.
 */
function useVisibleError() {
  const field = useFieldContext<unknown>()
  const submitted = useSelector(field.form.store, (s) => s.submissionAttempts > 0)
  const error = useSelector(field.store, (s) =>
    s.meta.isBlurred || submitted ? (s.meta.errors.map(errorText).find(Boolean) ?? null) : null,
  )
  return {field, error, errorId: `${field.name}-error`}
}

function FieldShell({
  id,
  label,
  description,
  error,
  errorId,
  children,
}: {
  id: string
  label?: React.ReactNode
  description?: React.ReactNode
  error: string | null
  errorId: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      {children}
      {description && !error ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      {error ? (
        <p id={errorId} role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  )
}

type FieldProps<P> = Omit<P, 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'name' | 'id'> & {
  label?: React.ReactNode
  description?: React.ReactNode
  /** Defaults to the field name. */
  id?: string
}

/** A text `<Input>` bound to a string field: `<form.AppField name="x">{(f) => <f.TextField label="X" />}`. */
export function TextField({
  label,
  description,
  id,
  format,
  ...props
}: FieldProps<React.ComponentProps<typeof Input>> & {
  /** Reshapes what was typed before it is stored, such as a phone mask. */
  format?: (raw: string) => string
}) {
  const {field, error, errorId} = useVisibleError()
  const inputId = id ?? field.name
  return (
    <FieldShell id={inputId} label={label} description={description} error={error} errorId={errorId}>
      <Input
        {...props}
        id={inputId}
        name={field.name}
        value={(field.state.value as string | null | undefined) ?? ''}
        onChange={(e) => field.handleChange(format ? format(e.target.value) : e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
    </FieldShell>
  )
}

/** A `<Textarea>` bound to a string field. */
export function TextareaField({label, description, id, ...props}: FieldProps<React.ComponentProps<typeof Textarea>>) {
  const {field, error, errorId} = useVisibleError()
  const inputId = id ?? field.name
  return (
    <FieldShell id={inputId} label={label} description={description} error={error} errorId={errorId}>
      <Textarea
        {...props}
        id={inputId}
        name={field.name}
        value={(field.state.value as string | null | undefined) ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
    </FieldShell>
  )
}

/** A `SearchableSelect` bound to a string field ('' for none). */
export function SelectField({
  label,
  description,
  options,
  placeholder,
  searchable,
  creatable,
  className,
}: {
  label?: React.ReactNode
  description?: React.ReactNode
  options: {value: string; label: string}[]
  placeholder?: string
  searchable?: boolean
  /** Lets the person type a value that isn't in the list (SearchableSelect's "Add …" row). */
  creatable?: boolean
  className?: string
}) {
  const {field, error, errorId} = useVisibleError()
  return (
    <FieldShell id={field.name} label={label} description={description} error={error} errorId={errorId}>
      <SearchableSelect
        value={(field.state.value as string | null | undefined) ?? ''}
        onValueChange={(v) => {
          field.handleChange(v)
          // A pick is a finished edit: show its error now rather than on a blur the popover never sends.
          field.handleBlur()
        }}
        options={options}
        placeholder={placeholder}
        searchable={searchable}
        creatable={creatable}
        className={className}
      />
    </FieldShell>
  )
}

/** A `MultiSelect` bound to a string array field. */
export function MultiSelectField({
  label,
  description,
  ...props
}: Omit<React.ComponentProps<typeof MultiSelect>, 'value' | 'onValueChange'> & {
  label?: React.ReactNode
  description?: React.ReactNode
}) {
  const {field, error, errorId} = useVisibleError()
  return (
    <FieldShell id={field.name} label={label} description={description} error={error} errorId={errorId}>
      <MultiSelect
        {...props}
        value={(field.state.value as string[] | undefined) ?? []}
        onValueChange={(v) => {
          field.handleChange(v)
          field.handleBlur()
        }}
      />
    </FieldShell>
  )
}

/** A `PersonPicker` bound to a contact id field (null for none). */
export function PersonField({
  label,
  description,
  ...props
}: Omit<React.ComponentProps<typeof PersonPicker>, 'value' | 'onChange'> & {
  label?: React.ReactNode
  description?: React.ReactNode
}) {
  const {field, error, errorId} = useVisibleError()
  return (
    <FieldShell id={field.name} label={label} description={description} error={error} errorId={errorId}>
      <PersonPicker
        {...props}
        value={(field.state.value as number | null | undefined) ?? null}
        onChange={(v) => {
          field.handleChange(v)
          field.handleBlur()
        }}
      />
    </FieldShell>
  )
}

/** A `DatePicker` bound to a `yyyy-mm-dd` string field ('' for none). */
export function DateField({
  label,
  description,
  placeholder,
}: {
  label?: React.ReactNode
  description?: React.ReactNode
  placeholder?: string
}) {
  const {field, error, errorId} = useVisibleError()
  return (
    <FieldShell id={field.name} label={label} description={description} error={error} errorId={errorId}>
      <DatePicker
        value={(field.state.value as string | null | undefined) ?? ''}
        onChange={(v) => {
          field.handleChange(v)
          field.handleBlur()
        }}
        placeholder={placeholder}
      />
    </FieldShell>
  )
}

/** A `DateTimePicker` bound to a local `yyyy-mm-ddTHH:mm` string field ('' for none). */
export function DateTimeField({
  label,
  description,
  placeholder,
}: {
  label?: React.ReactNode
  description?: React.ReactNode
  placeholder?: string
}) {
  const {field, error, errorId} = useVisibleError()
  return (
    <FieldShell id={field.name} label={label} description={description} error={error} errorId={errorId}>
      <DateTimePicker
        value={(field.state.value as string | null | undefined) ?? ''}
        onChange={(v) => {
          field.handleChange(v)
          field.handleBlur()
        }}
        placeholder={placeholder}
      />
    </FieldShell>
  )
}

/** A `TimePicker` bound to an `HH:mm` string field ('' for none). */
export function TimeField({
  label,
  description,
  id,
  placeholder,
  step,
  className,
}: {
  label?: React.ReactNode
  description?: React.ReactNode
  id?: string
  placeholder?: string
  step?: number
  className?: string
}) {
  const {field, error, errorId} = useVisibleError()
  const inputId = id ?? field.name
  return (
    <FieldShell id={inputId} label={label} description={description} error={error} errorId={errorId}>
      <TimePicker
        id={inputId}
        name={field.name}
        value={(field.state.value as string | null | undefined) ?? ''}
        onChange={(v) => field.handleChange(v)}
        onBlur={field.handleBlur}
        placeholder={placeholder}
        step={step}
        className={className}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
    </FieldShell>
  )
}

/** A checkbox with its label beside it, bound to a boolean field. */
export function CheckboxField({label, id}: {label: React.ReactNode; id?: string}) {
  const field = useFieldContext<boolean>()
  const inputId = id ?? field.name
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={inputId}
        checked={!!field.state.value}
        onCheckedChange={(v) => field.handleChange(v === true)}
        onBlur={field.handleBlur}
      />
      <Label htmlFor={inputId} className="cursor-pointer text-sm font-normal">
        {label}
      </Label>
    </div>
  )
}

/**
 * The form's submit button. Disabled while submitting, or while an error is showing. An error that
 * isn't showing yet (a field not reached) leaves it enabled, so pressing it reveals what's missing.
 * Put it inside `<form.AppForm>`, in a `<form>` whose onSubmit calls `form.handleSubmit()`.
 */
export function SubmitButton({
  children,
  pendingLabel = 'Saving…',
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'type'> & {pendingLabel?: React.ReactNode}) {
  const form = useFormContext()
  const isSubmitting = useSelector(form.store, (s) => s.isSubmitting)
  const errorShowing = useSelector(form.store, (s) => {
    const submitted = s.submissionAttempts > 0
    const metas = Object.values(s.fieldMeta as Record<string, {isBlurred?: boolean; errors?: unknown[]} | undefined>)
    return metas.some((m) => m && (m.isBlurred || submitted) && (m.errors ?? []).some((e) => errorText(e)))
  })
  return (
    <Button {...props} type="submit" disabled={props.disabled || errorShowing || isSubmitting}>
      {isSubmitting ? pendingLabel : children}
    </Button>
  )
}
