// The engine behind ConfirmButton (CONTEXT.md → Confirm Button; docs/conventions/confirmations.md).
// Modelled on Kent C. Dodds' useDoubleCheck (Epic Stack, app/utils/misc.tsx): the first press arms,
// the second acts. Ours also disarms on its own, because Safari on the iPad and iPhone never focuses
// a tapped button, so the blur that Kent's version relies on never comes.
import {useCallback, useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

/** How long an armed button waits for the second press. */
export const ARMED_FOR_MS = 3000
/** A second press sooner than this is the same double-click, not a decision. */
export const SECOND_PRESS_AFTER_MS = 300

export type PressResult = 'arm' | 'ignore' | 'confirm'

/** What a press does, given when the button was armed (null: not armed). */
export function pressResult(armedAt: number | null, now: number): PressResult {
  if (armedAt === null) return 'arm'
  const since = now - armedAt
  if (since < SECOND_PRESS_AFTER_MS) return 'ignore'
  if (since >= ARMED_FOR_MS) return 'arm'
  return 'confirm'
}

export interface DoubleCheckOptions {
  onConfirm: () => void
  /** Shown as a warning toast while armed, closed when the button acts or disarms. */
  warning?: string
}

/**
 * `press()` from the button's click (or a menu item's select): returns true when it acted.
 * `ref` goes on the element; a press or tap outside it, Escape, or scrolling it out of view disarms.
 */
export function useDoubleCheck<T extends HTMLElement>({onConfirm, warning}: DoubleCheckOptions) {
  const ref = useRef<T>(null)
  const armedAt = useRef<number | null>(null)
  const [armed, setArmed] = useState(false)
  const toastId = useRef<string | number | null>(null)

  const disarm = useCallback(() => {
    armedAt.current = null
    setArmed(false)
    if (toastId.current !== null) toast.dismiss(toastId.current)
    toastId.current = null
  }, [])

  const press = useCallback(() => {
    const result = pressResult(armedAt.current, Date.now())
    if (result === 'ignore') return false
    if (result === 'confirm') {
      disarm()
      onConfirm()
      return true
    }
    armedAt.current = Date.now()
    setArmed(true)
    // Focus it, so Escape reaches it and a keyboard's second Enter or Space lands on it.
    ref.current?.focus({preventScroll: true})
    if (warning) toastId.current = toast.warning(warning, {duration: ARMED_FOR_MS})
    return false
  }, [disarm, onConfirm, warning])

  useEffect(() => {
    if (!armed) return
    const el = ref.current
    const timer = window.setTimeout(disarm, ARMED_FOR_MS)
    const onPointerDown = (e: PointerEvent) => {
      if (el && e.target instanceof Node && el.contains(e.target)) return
      disarm()
    }
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') disarm()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    el?.addEventListener('keydown', onEscape)
    const observer =
      el && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            if (entry && !entry.isIntersecting) disarm()
          })
        : null
    if (el) observer?.observe(el)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', onPointerDown, true)
      el?.removeEventListener('keydown', onEscape)
      observer?.disconnect()
    }
  }, [armed, disarm])

  // An armed button that unmounts (its menu closed, its row deleted) takes its toast with it.
  useEffect(
    () => () => {
      if (toastId.current !== null) toast.dismiss(toastId.current)
    },
    [],
  )

  return {ref, armed, press, disarm}
}
