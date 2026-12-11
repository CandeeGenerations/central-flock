# Forms (TanStack Form + Zod)

Form state lives in **TanStack Form** (`@tanstack/react-form`, pinned to an exact version), validated
with **Zod** schemas through Standard Schema. It replaces one `useState` per field. Phase 7 of
[plans/tanstack-migration.md](../../plans/tanstack-migration.md) moves the forms over section by
section; the hook layer (autosave, unsaved changes, Unsent Message) moved first.

## Use

- **`useAppForm`** from `@/components/form/app-form`, never `useForm` directly. It carries the shared
  field components (`TextField` (with an optional `format`, such as a phone mask), `TextareaField`,
  `SelectField`, `MultiSelectField`, `DateField`, `DateTimeField`, `PersonField`, `CheckboxField`) and `SubmitButton`, which show a field's first error
  once it has been left or a submit was tried.

  ```tsx
  // src/components/rsvp/rsvp-entry-edit-modal.tsx
  const form = useAppForm({
    defaultValues: {headcount: entry.headcount?.toString() ?? '', note: entry.note ?? ''},
    validators: {onChange: entrySchema},
    onSubmit: ({value}) => updateMutation.mutateAsync(value).catch(() => {}),
  })
  // …
  <form.AppField name="headcount">{(field) => <field.TextField label="Headcount" />}</form.AppField>
  <form.AppForm><form.SubmitButton>Save</form.SubmitButton></form.AppForm>
  ```

- **Validation:** a Zod schema in `validators` (`onChange`, `onBlur` or `onSubmit`). Keep values in the
  shape the inputs hold (strings for number boxes) and convert in `onSubmit`.
- **Submitting:** a real `<form>` whose `onSubmit` calls `e.preventDefault()` and `form.handleSubmit()`,
  so Enter submits. The mutation toasts its own error; catch the rejection in `onSubmit`.
- **Seeding from the server:** the query data goes in `defaultValues`. To pick up a refetch, call
  `form.reset(serverCopy)` in an effect on the query data (it leaves the form untouched). Render the
  form only once the data is there: split the editor into its own component, as
  `src/pages/sunday-school-roll/roll-view-page.tsx` does.
- **Reading values to render** (a preview that follows typing): `useSelector(form.store, (s) => …)`,
  selecting only what the component needs.
- **Save-button forms on settings pages:** `useFormSavedCopy(form, saved)` reseeds the form when the
  server copy changes and returns whether the values differ, for enabling Save
  (`src/pages/schedules-settings/shared.tsx`).
- **Fields that save when left** (settings that never had a Save button): a form-level
  `listeners: {onBlur: ({formApi}) => void save(validFields(schema, formApi.state.values))}`, where
  `save` sends only what changed. `validFields` (`src/components/form/valid-fields.ts`) drops the
  fields that fail the schema, so one invalid field doesn't block saving the others (`handleSubmit`
  would). Don't reseed after each save: the values already match, and a reset would drop typing in
  the next field (`src/pages/schedules-settings/fair-booth-section.tsx`).
- **Lists edited as a whole** (footer blocks, bullets): one array field rendered by a plain
  `{value, onChange}` list component inside `<form.Field>`.
- **What stays plain state:** search and filter boxes, one-field click-to-edit cells in a table
  (rename a household, edit a variable in its row), a lone week picker in a dialog, and scratch boxes
  that are never saved. They have nothing to validate or submit.
- **Row editors that autosave in channels** (the music service editor's lines, booth lines and service
  fields) keep `useAutosave` per channel: each row is edited in place with undo, and the channels
  save separately. A form there would only wrap the same draft.
- **Seeding without losing typing** (devotion page): reseed in an effect only when the server row
  changed and the values still match the last seed; keep the last seed in a ref, and move it forward
  after each save.
- **Values kept between visits** (Hymns prep): defaults from `usePersistedState`, and a form-level
  `listeners.onChange` that writes the values back.
- **Fields shared by two forms** (Add Person and the person page's editor): `withForm` with the
  schema and default values, rendered as `<PersonFields form={form} … />`
  (`src/components/people/person-form.tsx`).
- **A small form inside a bigger one** (the template editor's Add variable row): give it its own
  `useAppForm`, but not its own `<form>` element; submit it from Enter and its button.
- **Array fields:** `form.pushFieldValue`, `removeFieldValue`, `swapFieldValues`, or
  `setFieldValue(name, (prev) => …)`.

## The hook layer

| Need                                      | Hook                                                          |
| ----------------------------------------- | ------------------------------------------------------------- |
| Hold the page while edits are unsaved     | `useFormUnsavedChanges(form, savedCopy)` → `{dirty, blocker}` |
| Save as you type (one in flight, retries) | `useFormAutosave(form, {save})` → the `useAutosave` API       |
| Keep an Unsent Message (ADR 0035)         | `useFormUnsentMessage(form, {key, baseline})`                 |

- They watch the form's store outside React, so typing doesn't re-render the page. `form.reset(...)` is
  never an edit: it isn't autosaved or buffered.
- `useFormUnsavedChanges` compares with the copy you pass, built from the query data in the same shape
  as the values. Don't read `form.options.defaultValues`: the object `useAppForm` returns copies its
  options once, so they go stale after a reset.
- With autosave, a committed pick that should save now: `setFieldValue`, then `autosave.flush()`.
- Render `<UnsavedChangesDialog blocker={blocker} onSave={…}>` as before.

- **A big page whose state isn't all fields** (Compose): keep the message in one form, in the shape it
  is saved and buffered in, and give the rest of the page accessors over it (`content`/`setContent`,
  a `Set` view over a stored id list). Fill it from the server copy with `form.reset(…, {keepDefaultValues:
true})` in an effect, and capture the Unsent Message baseline once the form is ready
  (`src/pages/message-compose-page.tsx`).

The devtools panel ([devtools.md](./devtools.md)) has a Form tab.

## Don't

- A `useState` per field, or a hand-rolled `dirty` comparison, in a new or changed form.
- `useForm` from `@tanstack/react-form`; use `useAppForm` (lint-enforced).
- Hand-written validation messages in `onClick`; put the rule in the schema.
- `useAutosave` or `useUnsavedChanges` directly (lint-enforced outside `src/hooks`; the music service
  editor opts out on its import lines). `useUnsentAutosave` is gone.
- `onChange={(e) => setX(e.target.value)}` on a control inside a `<form>` (lint-enforced): render it
  through `form.AppField`. A scratch box that is never saved can opt out with a reason.
