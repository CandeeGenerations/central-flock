import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Textarea} from '@/components/ui/textarea'
import {useSelector} from '@tanstack/react-form'
import type * as React from 'react'

import {useFieldContext, useFormContext} from './form-context'

/** A Standard Schema issue (Zod's included) or a plain string from a function validator. */
function errorText(error: unknown): string | null {
  if (!error) return null
  if (typeof error === 'string') return error
  if (typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return null
}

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
export function TextField({label, description, id, ...props}: FieldProps<React.ComponentProps<typeof Input>>) {
  const {field, error, errorId} = useVisibleError()
  const inputId = id ?? field.name
  return (
    <FieldShell id={inputId} label={label} description={description} error={error} errorId={errorId}>
      <Input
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

/**
 * The form's submit button: disabled while submitting or while a shown error blocks it. Put it
 * inside `<form.AppForm>`, in a `<form>` whose onSubmit calls `form.handleSubmit()`.
 */
export function SubmitButton({
  children,
  pendingLabel = 'Saving…',
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'type'> & {pendingLabel?: React.ReactNode}) {
  const form = useFormContext()
  const canSubmit = useSelector(form.store, (s) => s.canSubmit)
  const isSubmitting = useSelector(form.store, (s) => s.isSubmitting)
  return (
    <Button {...props} type="submit" disabled={props.disabled || !canSubmit || isSubmitting}>
      {isSubmitting ? pendingLabel : children}
    </Button>
  )
}
