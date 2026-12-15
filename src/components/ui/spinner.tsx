import {cn} from '@/lib/utils'
import {useId} from 'react'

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
 * The three birds of the Central Flock logo (`public/logos/default-monochrome.svg`), largest first.
 * `body` is the point where the wings meet, which each bird flaps around.
 */
const BIRDS = [
  {
    body: [44.82, 45.78],
    delay: '0s',
    d: 'M49.27 34.759a32.65 32.65 0 014.344-1.82c2.613-.871 5.349-1.377 8.103-1.432 5.289-.105 10.478 1.492 14.962 4.256A30.715 30.715 0 0180.81 38.8c.404.355.982.941 1.434 1.371-27.186-12.207-37.428 5.623-37.428 5.623S31.128 22.722 0 42.274c.123-.123.337-.379.48-.531.452-.482.923-.951 1.403-1.41a43.616 43.616 0 012.256-1.998 43.492 43.492 0 013.036-2.299 40.964 40.964 0 013.745-2.309 36.154 36.154 0 014.384-2.027 32.256 32.256 0 014.953-1.459 28.915 28.915 0 015.449-.598c1.97-.025 3.94.162 5.872.553a30.342 30.342 0 016.229 1.992c2.293 1.01 4.465 2.279 6.51 3.721.269.189 1.449 1.047 1.541 1.15.638-.761 3.412-2.3 3.412-2.3z',
  },
  {
    body: [35.89, 22.04],
    delay: '-0.18s',
    d: 'M36.809 16.233c-.059-.072-.826-.676-1.002-.811a25.246 25.246 0 00-4.26-2.659 20.265 20.265 0 00-4.118-1.495 18.67 18.67 0 00-3.915-.523 19.29 19.29 0 00-3.664.26 21.41 21.41 0 00-3.353.847 24.026 24.026 0 00-2.987 1.243c-.882.434-1.737.921-2.567 1.447-.719.457-1.416.943-2.092 1.461-.535.406-1.057.834-1.562 1.277-.333.295-.66.597-.975.908-.1.098-.25.264-.335.343 21.344-12.278 29.905 3.521 29.905 3.521s7.32-11.667 25.198-2.789c-.29-.3-.662-.707-.923-.955a20.602 20.602 0 00-2.687-2.141c-2.93-1.967-6.36-3.171-9.903-3.238a18.357 18.357 0 00-5.461.748 21.952 21.952 0 00-2.955 1.105c-.001 0-1.897.958-2.344 1.451z',
  },
  {
    body: [45.11, 5.99],
    delay: '-0.36s',
    d: 'M45.232 2.653a13.799 13.799 0 00-.621-.389 14.337 14.337 0 00-2.588-1.208c-.787-.273-1.6-.466-2.427-.562a10.549 10.549 0 00-2.247-.026c-.694.066-1.381.201-2.049.397-.631.185-1.244.424-1.835.708-.554.264-1.087.569-1.602.906a15.56 15.56 0 00-1.35.993 17.066 17.066 0 00-1.875 1.796 14.09 14.09 0 00-.488.579c-.05.062-.123.166-.166.218 11.208-8.396 17.123-.064 17.123-.064s3.332-7.088 14.033-3.303c-.184-.149-.423-.354-.586-.476a11.768 11.768 0 00-1.663-1.024C55.102.288 53.082-.156 51.078.049a10.46 10.46 0 00-3.031.797c-.551.236-1.082.515-1.592.827.001 0-1.004.671-1.223.98z',
  },
] as const

/** Loading indicator: the logo's flock with its wings flapping. */
export function Spinner({className, size = 'md', tone = 'brand'}: SpinnerProps) {
  const gradientId = useId()
  // Three birds blur together at icon size, so the small spinner flaps the largest one alone.
  const solo = size === 'sm'
  const birds = solo ? BIRDS.slice(0, 1) : BIRDS
  return (
    <svg
      role="img"
      aria-label="Loading"
      viewBox={solo ? '-1 23 84.24 30' : '-1 -9 84.24 66'}
      className={cn('shrink-0', sizeClasses[size], className)}
      fill={tone === 'brand' ? `url(#${gradientId})` : 'currentColor'}
    >
      {tone === 'brand' && (
        <defs>
          <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="82" y2="38">
            <stop offset="0%" stopColor="rgb(101, 102, 206)" />
            <stop offset="100%" stopColor="rgb(219, 193, 208)" />
          </linearGradient>
        </defs>
      )}
      {birds.map((bird) => (
        <path
          key={bird.delay}
          d={bird.d}
          className="animate-flock-flap motion-reduce:animate-none"
          style={{
            transformBox: 'view-box',
            transformOrigin: `${bird.body[0]}px ${bird.body[1]}px`,
            animationDelay: bird.delay,
          }}
        />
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

export function InlineSpinner() {
  return (
    <div className="p-6 flex items-center gap-2 text-muted-foreground">
      <Spinner size="sm" />
      <span>Loading…</span>
    </div>
  )
}
