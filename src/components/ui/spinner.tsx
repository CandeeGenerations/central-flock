import {cn} from '@/lib/utils'
import {useId, useSyncExternalStore} from 'react'

import {BIRD_AT_REST, WINGBEAT_LIFT, WINGBEAT_SHAPES, WINGBEAT_TIMING} from './flock-wingbeat'

interface SpinnerProps {
  className?: string
  size?: 'sm' | 'md' | 'lg'
  /** `brand` paints the birds in the logo's gradient; `current` uses the text colour (for filled buttons). */
  tone?: 'brand' | 'current'
}

const sizeClasses = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
}

/**
 * The three birds of the Central Flock logo (`public/logos/default-monochrome.svg`), largest first: where each
 * body sits and how big the bird is next to the largest. They sit a little further apart than in the logo, so
 * raised wings don't touch the bird above. Each beats a moment after the one before, so the flock ripples.
 */
const BIRDS = [
  {x: 44.82, y: 47, scale: 1, begin: '0s'},
  {x: 35.89, y: 19, scale: 0.67, begin: '-0.18s'},
  {x: 45.11, y: 1.5, scale: 0.38, begin: '-0.36s'},
] as const

/** Square frames that hold the whole wingbeat: the flock, or the largest bird alone. */
const VIEW_BOX = {flock: '-4.5 -12.25 90.5 90.5', solo: '-4.5 -1.25 90.5 90.5'}

const reducedMotion = '(prefers-reduced-motion: reduce)'
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(reducedMotion)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const prefersReducedMotion = () => window.matchMedia(reducedMotion).matches

/** Loading indicator: the logo's flock flapping its wings. */
export function Spinner({className, size = 'md', tone = 'brand'}: SpinnerProps) {
  const gradientId = useId()
  const still = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false)
  // Three birds blur together at icon size, so the small spinner flaps the largest one alone.
  const solo = size === 'sm'
  const birds = solo ? BIRDS.slice(0, 1) : BIRDS
  return (
    <svg
      role="img"
      aria-label="Loading"
      viewBox={solo ? VIEW_BOX.solo : VIEW_BOX.flock}
      className={cn('shrink-0', sizeClasses[size], className)}
      fill={tone === 'brand' ? `url(#${gradientId})` : 'currentColor'}
    >
      {tone === 'brand' && (
        <defs>
          {/* In each bird's own coordinates, so every bird shades purple to pink across its wings like the logo. */}
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="-45" y1="-20" x2="40" y2="20">
            <stop offset="0%" stopColor="rgb(101, 102, 206)" />
            <stop offset="100%" stopColor="rgb(219, 193, 208)" />
          </linearGradient>
        </defs>
      )}
      {birds.map((bird) => (
        <g key={bird.begin} transform={`translate(${bird.x} ${bird.y}) scale(${bird.scale})`}>
          <g>
            {!still && (
              <animateTransform
                attributeName="transform"
                type="translate"
                values={WINGBEAT_LIFT}
                begin={bird.begin}
                {...WINGBEAT_TIMING}
              />
            )}
            <path d={BIRD_AT_REST}>
              {!still && <animate attributeName="d" values={WINGBEAT_SHAPES} begin={bird.begin} {...WINGBEAT_TIMING} />}
            </path>
          </g>
        </g>
      ))}
    </svg>
  )
}

export function PageSpinner() {
  return (
    <div className="flex items-center justify-center py-8">
      <Spinner size="lg" className="h-12 w-12" />
    </div>
  )
}

/** The small flock beside a label, for a section or list that is still loading. */
export function InlineSpinner({label = 'Loading…', className}: {label?: string; className?: string}) {
  return (
    <div className={cn('p-6 flex items-center gap-2 text-muted-foreground', className)}>
      <Spinner size="sm" />
      <span>{label}</span>
    </div>
  )
}
