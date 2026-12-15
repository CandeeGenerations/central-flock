import type {KeyboardEvent} from 'react'

// True for an Enter press that should act (submit, commit, add). Enter also confirms a word in an
// IME (Chinese, Japanese, Korean input); that press arrives with isComposing set, or keyCode 229 in
// Safari, and must be left to the IME. Use this in onKeyDown instead of e.key === 'Enter'.
export function isEnterKey(e: KeyboardEvent): boolean {
  return e.key === 'Enter' && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229
}
