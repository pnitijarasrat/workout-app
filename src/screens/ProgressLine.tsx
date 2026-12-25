import type { ProgressPoint } from '../rules'

const width = 350
const height = 110
/** Room for the last point's dot. */
const edge = 6

/** A line through an exercise's points, spaced by time. It needs at least two. */
export function ProgressLine({ points, label }: { points: ProgressPoint[]; label: string }) {
  const x = scale(points.map(({ startedAt }) => startedAt), edge, width - edge)
  const y = scale(points.map(({ level }) => level), height - edge, edge)
  const last = points.at(-1)!

  return (
    <svg className="line" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <polyline points={points.map(({ startedAt, level }) => `${x(startedAt)},${y(level)}`).join(' ')} />
      <circle cx={x(last.startedAt)} cy={y(last.level)} r={5} />
    </svg>
  )
}

/** Spreads values between two positions, or puts them in the middle if they are all the same. */
function scale(values: number[], from: number, to: number) {
  const least = Math.min(...values)
  const range = Math.max(...values) - least
  return (value: number) => (range === 0 ? (from + to) / 2 : from + ((value - least) / range) * (to - from))
}
