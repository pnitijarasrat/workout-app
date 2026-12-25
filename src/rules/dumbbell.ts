export const weightStepKg = 2
const lightestKg = 2
const heaviestKg = 24

/** One step heavier or lighter, or the same weight if the dumbbell goes no further. */
export function stepWeight(weightKg: number, step: 1 | -1): number {
  return Math.min(heaviestKg, Math.max(lightestKg, weightKg + step * weightStepKg))
}

/** The nearest step at or below a weight. */
export function roundDownWeight(weightKg: number): number {
  return Math.floor(weightKg / weightStepKg) * weightStepKg
}
