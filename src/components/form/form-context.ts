import {createFormHookContexts} from '@tanstack/react-form'

// The contexts behind `useAppForm`, in their own module so the field components and the hook can
// both import them without a cycle (docs/conventions/forms.md).
export const {fieldContext, formContext, useFieldContext, useFormContext} = createFormHookContexts()
