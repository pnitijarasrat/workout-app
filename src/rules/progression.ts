import { stepWeight, weightStepKg } from './dumbbell'
import { type Exercise, getExercise } from './exercises'
import type { SavedData, SavedSet } from './log'
import type { PlannedExercise, RepRange } from './plan'

/** An exercise's targets for one workout, worked out from the workouts before it. */
export type Progress = {
  /** Shared by all sets. Null for a bodyweight exercise. */
  weightKg: number | null
  /** One per set. Null shows the rep range, until the set has been done once. */
  reps: (number | null)[]
  /** Why, in a short sentence or two. */
  reason: string
}

/** The targets after every workout in `saved`. An exercise's history is the same in A and B. */
export function progressOf(saved: SavedData, planned: PlannedExercise): Progress {
  const { exerciseId, setCount, repRange } = planned
  const exercise = getExercise(exerciseId)
  const first: Progress = {
    weightKg: exercise.startKg,
    reps: Array.from({ length: setCount }, () => null),
    reason: `First time: aim for ${repRange.min}-${repRange.max} reps on every set.`,
  }
  return saved.workouts
    .toSorted((a, b) => a.startedAt - b.startedAt)
    .map(({ id }) => saved.sets.filter((set) => set.workoutId === id && set.exerciseId === exerciseId))
    .filter((done) => done.length > 0)
    .reduce((before, done) => progressAfter(before, done, exercise, planned), first)
}

/** Upper-body dumbbell lifts this light go up by a large share of their weight, so they need extra reps first. */
const lightKg = 6
const extraReps = 5

/** The reps every set must reach before the weight goes up. */
function repsNeeded({ body }: Exercise, weightKg: number | null, { max }: RepRange): number {
  return body === 'upper' && weightKg !== null && weightKg <= lightKg ? max + extraReps : max
}

/** The weight used for most sets, or the later one if tied. */
function weightUsed(done: SavedSet[]): number | null {
  const lastFirst = done.toSorted((a, b) => b.number - a.number).map(({ weightKg }) => weightKg)
  const count = (weightKg: number | null) => lastFirst.filter((other) => other === weightKg).length
  return lastFirst.reduce((most, weightKg) => (count(weightKg) > count(most) ? weightKg : most))
}

function progressAfter(
  before: Progress,
  done: SavedSet[],
  exercise: Exercise,
  { setCount, repRange }: PlannedExercise,
): Progress {
  // What was logged wins: another weight becomes the exercise's weight.
  const weightKg = weightUsed(done)
  const changed = weightKg !== before.weightKg
  const atWeight = done.filter((set) => set.weightKg === weightKg)
  const needed = repsNeeded(exercise, weightKg, repRange)
  const allAtBottom = before.reps.map(() => repRange.min)

  const heavierKg = weightKg && stepWeight(weightKg, 1)
  if (heavierKg !== weightKg && atWeight.filter(({ reps }) => reps >= needed).length === setCount) {
    const reason = `Every set reached ${needed} last time, so ${weightStepKg} kg heavier.`
    return { weightKg: heavierKg, reps: allAtBottom, reason }
  }

  const isFirst = before.reps.every((target) => target === null)
  if (isFirst && atWeight.filter(({ reps }) => reps < repRange.min).length > setCount / 2) {
    const lighterKg = weightKg && stepWeight(weightKg, -1)
    const step = lighterKg === weightKg ? `aim for ${repRange.min}` : `${weightStepKg} kg lighter`
    const reason = `Most sets were below ${repRange.min} last time, so ${step}.`
    return { weightKg: lighterKg, reps: allAtBottom, reason }
  }

  const lowest = Math.min(...atWeight.map(({ reps }) => reps))
  let raised = 0
  const reps = before.reps.map((target, index) => {
    const set = done.find(({ number }) => number === index + 1)
    if (!set) return target && Math.min(needed, target)
    if (set.weightKg !== weightKg) return Math.min(needed, lowest)
    // A target is for its own weight, so it can't be missed at another.
    if (!changed && target !== null && set.reps < target) return target
    if (set.reps < needed) raised++
    return Math.min(needed, set.reps + 1)
  })
  const reason = changed
    ? `You changed to ${weightKg} kg last time, so targets build from there.`
    : explain(raised, reps, heavierKg !== weightKg, needed, repRange)
  return { weightKg, reps, reason }
}

function explain(
  raised: number,
  reps: Progress['reps'],
  canGoHeavier: boolean,
  needed: number,
  { max }: RepRange,
): string {
  if (reps.some((target) => target !== null && target > max)) {
    return `Light weights need extra reps: reach ${needed} on every set to add ${weightStepKg} kg.`
  }
  if (raised === reps.length) return 'One more rep than last time.'
  if (raised > 0) return 'One more rep on some sets. The rest keep their target.'
  return canGoHeavier
    ? `Same targets as last time. Reach ${needed} on every set to add ${weightStepKg} kg.`
    : 'Same targets as last time.'
}
