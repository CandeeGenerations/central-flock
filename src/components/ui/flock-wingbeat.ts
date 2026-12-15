/**
 * Wing shapes for the flapping-flock loading indicator (`Spinner`).
 *
 * Each bird is drawn the way the logo draws it, two crescent wings meeting at the body, but built from a shoulder
 * and a wrist so the wing can bend through a wingbeat: a fast downstroke with the wings spread, then a slower
 * upstroke with the wrist folded. Every pose uses the same path commands, so SVG can morph one into the next.
 *
 * Coordinates are the largest logo bird's, with the body at the origin and y pointing down.
 */

interface WingPose {
  /** Shoulder angle in degrees, up from level. */
  shoulder: number
  /** Wrist bend in degrees relative to the upper wing; negative droops the tip. */
  wrist: number
  /** How much of the forearm is spread; below 1 folds the wing on the upstroke. */
  spread?: number
}

const LEFT = {upper: 25, fore: 25}
const RIGHT = {upper: 20, fore: 22}
/** Wing thickness at the body: the notch on top to the point underneath. */
const THICKNESS = 10

type Point = [number, number]

const rad = (deg: number) => (deg * Math.PI) / 180
const round = (n: number) => Math.round(n * 100) / 100
const along = (p: Point, v: Point, k: number): Point => [p[0] + v[0] * k, p[1] + v[1] * k]
const fmt = (p: Point) => `${round(p[0])} ${round(p[1])}`

function wing(side: -1 | 1, size: {upper: number; fore: number}, {shoulder, wrist, spread = 1}: WingPose) {
  const dir = (deg: number): Point => [side * Math.cos(rad(deg)), -Math.sin(rad(deg))]
  const up = (deg: number): Point => {
    const [x, y] = dir(deg)
    return side > 0 ? [y, -x] : [-y, x]
  }
  const fore = size.fore * spread
  const d1 = dir(shoulder)
  const d2 = dir(shoulder + wrist)
  const n1 = up(shoulder)
  const n2 = up(shoulder + wrist)
  const elbow = along([0, 0], d1, size.upper)
  const tip = along(elbow, d2, fore)
  return {
    tip,
    upper1: along(along([0, 0], d1, size.upper * 0.45), n1, THICKNESS),
    upper2: along(along(elbow, d2, fore * 0.35), n2, THICKNESS * 0.55),
    lower1: along(along(elbow, d2, fore * 0.3), n2, THICKNESS * 0.12),
    lower2: along(along([0, 0], d1, size.upper * 0.55), n1, THICKNESS * 0.05),
  }
}

/** One bird as a closed path: under the body, out along the left wing, over the top, out along the right. */
function birdPath(shoulder: number, wrist: number, spread = 1) {
  const l = wing(-1, LEFT, {shoulder, wrist, spread})
  // The right wing is the far one in the logo, drawn a touch higher.
  const r = wing(1, RIGHT, {shoulder: shoulder + 3, wrist, spread})
  const notch: Point = [0, -THICKNESS * 0.55]
  const under: Point = [0, THICKNESS * 0.45]
  return [
    `M${fmt(under)}`,
    `C${fmt(l.lower2)} ${fmt(l.lower1)} ${fmt(l.tip)}`,
    `C${fmt(l.upper2)} ${fmt(l.upper1)} ${fmt(notch)}`,
    `C${fmt(r.upper1)} ${fmt(r.upper2)} ${fmt(r.tip)}`,
    `C${fmt(r.lower1)} ${fmt(r.lower2)} ${fmt(under)}Z`,
  ].join('')
}

/** The logo's pose, shown when motion is reduced. */
export const BIRD_AT_REST = birdPath(28, -55)

const TOP = birdPath(46, -30)
/** Poses through one wingbeat, with the body's rise on the downstroke. */
const BEAT = [
  {at: 0, d: TOP, lift: 0},
  {at: 0.22, d: birdPath(14, -8), lift: -1.5},
  {at: 0.42, d: birdPath(-20, -14), lift: -3.5},
  {at: 0.7, d: birdPath(16, -65, 0.82), lift: -1},
  {at: 1, d: TOP, lift: 0},
]

const EASE = '0.4 0 0.6 1'

/** SMIL attributes shared by the wing morph and the body lift. */
export const WINGBEAT_TIMING = {
  dur: '0.9s',
  repeatCount: 'indefinite',
  calcMode: 'spline',
  keyTimes: BEAT.map((k) => k.at).join(';'),
  keySplines: BEAT.slice(1)
    .map(() => EASE)
    .join(';'),
} as const

export const WINGBEAT_SHAPES = BEAT.map((k) => k.d).join(';')
export const WINGBEAT_LIFT = BEAT.map((k) => `0 ${k.lift}`).join(';')
