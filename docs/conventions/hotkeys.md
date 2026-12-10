# Keyboard shortcuts (TanStack Hotkeys)

Every keyboard shortcut is registered with **TanStack Hotkeys** (`@tanstack/react-hotkeys`, beta, pinned to
an exact version). It replaced the hand-written `keydown` listeners and `use-keyboard-shortcuts` in
Phase 5 of [plans/tanstack-migration.md](../../plans/tanstack-migration.md). Load its skill before
changing shortcuts: `pnpm exec intent load @tanstack/react-hotkeys#react-hotkeys`.

## Use

- **`useHotkey` in the component that owns the action**, so it registers on mount and goes away on
  unmount. Several keys for one component: `useHotkeys([...])`.
- **`Mod`** for the command key: Command on a Mac, Control elsewhere (`'Mod+K'`, `'Mod+Shift+Z'`).
  Write symbols as typed (`'+'`, `'Mod+,'`), never `'Shift+='`.
- **`enabled`** turns a shortcut on and off while mounted (a boolean, or a cheap getter such as "no dialog
  is open"). Don't leave it enabled and return early from the callback.
- **`meta: {name}`** on app-wide shortcuts, so the devtools panel lists them by name.
- **Keep the defaults** (`preventDefault`, `stopPropagation`, `ignoreInputs: 'auto'`) unless there's a
  reason: `ignoreInputs: true` when a `Mod` chord would steal a text field's own behaviour (undo and
  redo in `src/components/history/history-controls.tsx`); `requireReset: true` for toggles, so holding the keys doesn't flicker.

Example (`src/components/history/history-controls.tsx`, the shared History control):

```tsx
useHotkey('Mod+Z', () => undoMutation.mutate(), {
  ignoreInputs: true,
  enabled: () => canUndo && !busy && noDialogOpen(),
  meta: {name: `Undo ${hotkeyName}`},
})
```

## Showing a shortcut

A hint shows the keys with `<HotkeyLabel hotkey="Mod+J" />` inside its `<kbd>`, or `useHotkeyLabel()` for a
`title` (`src/components/hotkey-label.tsx`). Pass the same string the `useHotkey` call registers, so the
platform's label (⌘J or Ctrl+J) and the registration can't drift. Never show a shortcut that has no
`useHotkey` behind it.

## Where they are

| Keys                               | Where                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `Mod+D`, `Mod+,`, `Mod+J`, `Mod+P` | `src/components/app-shell.tsx` (dark mode, Settings, Compose, Add Person) |
| `Mod+K`, `Mod+Shift+K`             | `src/components/command-palette-provider.tsx`                             |
| `Mod+Z`, `Mod+Shift+Z`             | Shared History controls (Calendar Print), `src/components/history/`       |
| `Escape`, `+`, `-`                 | Talking points presenter                                                  |
| `Escape`                           | Fair booth schedule (leave Person focus mode)                             |

## Don't

- Add a `keydown` / `keyup` listener on `window` or `document`. Lint rule
  `central-flock-hotkeys/no-global-key-listener` (`lint/hotkey-rules.js`) fails it.
- Check `e.metaKey || e.ctrlKey` by hand. Use `Mod`, or `matchesKeyboardEvent(e.nativeEvent, 'Mod+Enter')`
  inside a widget's own `onKeyDown`.
- Install `@tanstack/hotkeys` directly; the React adapter re-exports it.
