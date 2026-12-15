import {createFormHook} from '@tanstack/react-form'

import {
  CheckboxField,
  DateField,
  DateTimeField,
  MultiSelectField,
  PersonField,
  SelectField,
  SubmitButton,
  TextField,
  TextareaField,
  TimeField,
} from './fields'
import {fieldContext, formContext} from './form-context'

/**
 * The app's one form hook (TanStack Form): `useAppForm` instead of `useForm`, so every form gets the
 * same field components and submit button. Validate with a Zod schema (Standard Schema) in
 * `validators`. See docs/conventions/forms.md.
 */
export const {useAppForm, withForm} = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    TextareaField,
    SelectField,
    MultiSelectField,
    DateField,
    DateTimeField,
    TimeField,
    PersonField,
    CheckboxField,
  },
  formComponents: {SubmitButton},
})
