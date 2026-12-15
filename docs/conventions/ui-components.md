# Shared UI components

Pages build from the shared components in `src/components/ui/` and `src/components/`, not from raw HTML
elements styled by hand. A hand-rolled copy drifts: it misses dark mode, focus rings, keyboard handling and
the phone layout the shared one already has. The audit that wrote this page (December 2026) moved the
stragglers over and added lint rules where the drift can be caught.

## Use

| Need                                  | Use                                                                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| A page's title row and actions        | `PageHeader` (`src/components/page-header.tsx`): `onBack`, `badges`, `subtitle`, `actions`; secondary actions fold into ⋯ on phones |
| A button, icon button or small action | `Button` with a `variant` (`ghost`, `outline`, `link`…) and `size` (`xs`, `icon-xs`…)                                               |
| A text link that runs an action       | `Button variant="link"`; inside a sentence add `size="inline"` (no box, the text's own size; `text-inherit` keeps its colour)       |
| A ⋯ / overflow menu                   | `DropdownMenu`, or `OverflowMenu` from `page-header.tsx` for `HeaderAction`s                                                        |
| "Are you sure?"                       | `useConfirm()` or `ConfirmDialog` (`src/components/confirm-dialog.tsx`)                                                             |
| Loading                               | `Spinner`, `PageSpinner`, `InlineSpinner` (`src/components/ui/spinner.tsx`)                                                         |
| Switching views on a page             | `Tabs` / `TabsList` / `TabsTrigger`                                                                                                 |
| A table of rows                       | `DataTable` (see [tables.md](./tables.md))                                                                                          |
| A form field                          | the `useAppForm` fields (see [forms.md](./forms.md)); `Input`, `Textarea`, `Select`                                                 |
| A checkbox / one-of-several choice    | `Checkbox` / `RadioGroup` + `RadioGroupItem`                                                                                        |
| A date range                          | `DateRangePicker` (presets included); one date: `DatePicker`; date and time: `DateTimePicker`                                       |
| A time of day                         | `TimePicker` (`src/components/ui/time-picker.tsx`, stores `HH:mm`); in a form, `f.TimeField`                                        |
| Choosing a file                       | `FilePickerButton`, or `useFilePicker()` for a drop zone or tile (`src/components/ui/file-picker.tsx`)                              |
| Picking a person / from a long list   | `PersonPicker`, `SearchableSelect`, `MultiSelect`                                                                                   |
| A search box                          | `SearchInput` (clear button and its Mod+Shift+K shortcut)                                                                           |
| A song                                | `SongInput` (`src/components/songs/song-input.tsx`)                                                                                 |

Example (`src/pages/rsvp/rsvp-list-page.tsx`):

```tsx
<PageHeader title="RSVPs" primary={{label: 'New RSVP List', icon: Plus, onClick: () => setCreateOpen(true)}} />
```

```tsx
const {confirm, dialog: confirmDialog} = useConfirm()
// …
confirm({title: 'Discard this scan?', confirmLabel: 'Discard', onConfirm: () => discard.mutate()})
```

## One look for controls

- Inputs, select triggers, pickers and default buttons are all `h-9` pills (`sm` controls are `h-8` or `h-9`).
- A field's fill is `bg-field` (`src/index.css`): white on the grey page, soft grey inside a card, dialog,
  popover, sheet or menu, translucent in dark mode. A hand-built field-like trigger uses
  `rounded-3xl border border-transparent bg-field`, never its own border or background.

## Fine as raw elements

- The overlay inputs drawn over a scanned page.
- Custom controls that no shared component covers: colour swatches, chips that toggle, rows in a picker list,
  words in the verse strip preview, nav items in the app shell.
- The crash screen in `src/routes/_app.tsx`, which renders when the app itself has failed (it uses no shared
  components on purpose).
- Printed sheets and grids that are not lists (they opt out of the table rule at the top of the file).

## Don't

- Call the browser's `confirm`, `alert` or `prompt`. Lint fails it (`no-restricted-globals`).
- Import any `Loader*` icon from `lucide-react` for a spinner. Lint fails it (`no-restricted-imports`). Every loading state shows the flapping flock: `Spinner` in buttons and next to icons, `InlineSpinner` (with a `label`) for a section or list, `PageSpinner` for a page. No bare "Loading…" text, `animate-spin` icons or `animate-pulse` skeleton bars.
- Write a raw `<table>` in a page. Lint fails it (`central-flock-tables/no-raw-table`, `lint/table-rules.js`).
- Use a native date box (`type="date"`, `datetime-local`, `month`, `week` on an `input`, `Input` or field). Lint
  fails it (`central-flock-ui/use-date-picker`, `lint/ui-rules.js`); use `DatePicker` / `DateTimePicker`.
- Use a native time box (`type="time"`). Lint fails it (`central-flock-ui/use-time-picker`); use `TimePicker` /
  `TimeField`.
- Wire a hidden `<input type="file">` to a ref and a button. Lint fails it (`central-flock-ui/use-file-picker`);
  use `FilePickerButton` / `useFilePicker`, which also clears the input so the same file can be picked again.
- Underline a raw `<button>` to make a text link. Lint fails any raw `<button>` with an `underline` class
  (`central-flock-ui/no-link-button`); use `Button variant="link"` (`size="inline"` in a sentence).
- Hand-style a `<button>` as a tab strip, a menu item or an icon button.
