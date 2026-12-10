import {CommandPalette} from '@/components/command-palette'
import {CommandPaletteContext, type CommandPaletteContextValue} from '@/components/command-palette-context'
import {useHotkey} from '@tanstack/react-hotkeys'
import {useCallback, useMemo, useState} from 'react'

function focusNearestTableSearch() {
  const el = document.querySelector<HTMLInputElement>('[data-search-input] input')
  if (el) {
    el.focus()
    el.select()
  }
}

export function CommandPaletteProvider({children}: {children: React.ReactNode}) {
  const [open, setOpen] = useState(false)

  const toggle = useCallback(() => setOpen((v) => !v), [])

  useHotkey('Mod+K', toggle, {requireReset: true, meta: {name: 'Command palette'}})
  useHotkey(
    'Mod+Shift+K',
    () => {
      setOpen(false)
      focusNearestTableSearch()
    },
    {meta: {name: 'Search this table'}},
  )

  const value = useMemo<CommandPaletteContextValue>(() => ({open, setOpen, toggle}), [open, toggle])

  return (
    <CommandPaletteContext.Provider value={value}>
      {children}
      <CommandPalette open={open} onOpenChange={setOpen} />
    </CommandPaletteContext.Provider>
  )
}
