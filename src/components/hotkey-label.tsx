import {type RegisterableHotkey, useFormatForDisplay} from '@tanstack/react-hotkeys'

/**
 * Formats a registered hotkey as this platform shows it: ⌘J on a Mac, Ctrl+J elsewhere. Hotkeys spaces Mac
 * symbols (⌘ J); the app has always written them together, so the spaces go.
 */
export function useHotkeyLabel(): (hotkey: RegisterableHotkey) => string {
  const format = useFormatForDisplay()
  return (hotkey) => format(hotkey).replace(/ /g, '')
}

/**
 * The keys of a hotkey hint, inside its <kbd>. Pass the same string the useHotkey call registers, so a hint
 * can't show keys that do nothing (docs/conventions/hotkeys.md).
 */
export function HotkeyLabel({hotkey}: {hotkey: RegisterableHotkey}) {
  return <>{useHotkeyLabel()(hotkey)}</>
}
