import {type RefObject, useLayoutEffect, useState} from 'react'

/**
 * The height from an element's top to the bottom of the window, less `gap` — what a
 * sticky side panel can use without running off screen. A fixed `100vh - x` can't know
 * how far down the panel starts (top bar, page header), so this measures it, again on
 * resize and whenever anything on the page scrolls.
 */
export function useViewportFitHeight(ref: RefObject<HTMLElement | null>, gap = 16): number | undefined {
  const [height, setHeight] = useState<number>()

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const top = Math.max(gap, el.getBoundingClientRect().top)
        setHeight(Math.max(240, Math.floor(window.innerHeight - top - gap)))
      })
    }
    measure()
    window.addEventListener('resize', measure)
    // Scroll events don't bubble, so listen in the capture phase to catch the app's scrolling main area too.
    document.addEventListener('scroll', measure, {capture: true, passive: true})
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', measure)
      document.removeEventListener('scroll', measure, {capture: true})
    }
  }, [ref, gap])

  return height
}
