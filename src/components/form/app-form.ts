import {createFormHook} from '@tanstack/react-form'

import {SubmitButton, TextField, TextareaField} from './fields'
import {fieldContext, formContext} from './form-context'

/**
 * The app's one form hook (TanStack Form): `useAppForm` instead of `useForm`, so every form gets the
 * same field components and submit button. Validate with a Zod schema (Standard Schema) in
 * `validators`. See docs/conventions/forms.md.
 */
export const {useAppForm, withForm} = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {TextField, TextareaField},
  formComponents: {SubmitButton},
})
