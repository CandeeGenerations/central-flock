# Confirmations

Asking before a destructive or overwriting action is a **Confirm Button** (CONTEXT.md → Confirmations): the
first press arms it, it turns red and names the consequence ("Delete?", "Replace passage?"), and only a
second press acts. A modal **Confirm Dialog** is kept for the few places where asking means showing
something a button can't. The model is Kent C. Dodds' `useDoubleCheck` from the Epic Stack; ours also
disarms on its own, because Safari on the iPad and iPhone never focuses a tapped button.

## Use

| Need                                               | Use                                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| A button or icon button that deletes or overwrites | `ConfirmButton` (`src/components/ui/confirm-button.tsx`) with `onConfirm` and `armedLabel` |
| The same in a ⋯ menu                               | `ConfirmMenuItem`: the first press keeps the menu open                                     |
| A page header action, or one folded into ⋯         | `HeaderAction` with `confirm: {armedLabel, warning?}`                                      |
| A Document Settings sheet action                   | `SettingsAction` with `confirm={{armedLabel}}`                                             |
| Something worth knowing before the 2nd press       | `warning`: shown as a warning toast while armed, closed when it acts or disarms            |
| A confirm that only applies sometimes              | `skipConfirm` (nothing to overwrite yet: act on the first press)                           |
| A review before acting, or a surprise              | `ConfirmDialog` / `useConfirm`, with the lint line disabled and the reason given           |

Example (`src/pages/group-detail-page.tsx`):

```tsx
<ConfirmButton
  variant="destructive"
  armedLabel="Delete group?"
  warning={groupId === prayerRequest.groupId ? PRAYER_REQUEST_GROUP_WARNING : undefined}
  onConfirm={() => deleteMutation.mutate()}
>
  <Trash2 className="h-4 w-4 mr-1" />
  Delete Group
</ConfirmButton>
```

## How it behaves

- Armed, a text button swaps its label in place and keeps its width; an icon button grows a red pill to
  the left of the icon, so the icon stays under the finger.
- It disarms after 3 seconds, on a press anywhere else, on Escape, or when it scrolls out of view.
- A second press within 300 ms is the same double-click and is ignored.
- Enter or Space on a focused Confirm Button follows the same two-press rule. A future delete shortcut
  goes through a Confirm Button too.
- It stops the click from reaching a clickable row.

## Kept as Confirm Dialogs

Send / Schedule to N recipients (a review), Clear empty households (lists them), removing a Shepherd's
Assistant (what happens to its History), Calendar Print's "Clear inline schedule selections" (a side
effect of another action), saving a Gwendolyn devotional with open scripture findings (asked after an async
check, not on the press), the RSVP merge review and the leave-page prompt for unsaved changes.

## Don't

- Import `@/components/confirm-dialog` for a plain "are you sure?". Lint fails it (`no-restricted-imports`);
  a kept Confirm Dialog disables the line with its reason.
- Hand-build a `Dialog` with Cancel and a red button to confirm something.
- Put "This cannot be undone" or reassurance ("they are not deleted") in a `warning`: the toast is for a
  consequence the label can't say.
