import { type Day, daysBetween } from './day'
import { stepWeight, weightStepKg } from './dumbbell'
import { easierSwap, type Exercise, getExercise } from './exercises'
import type { SavedData, SavedSet } from './log'
import type { PlannedExercise, RepRange } from './plan'

/** An exercise's targets for one workout, worked out from the workouts before it. */
export type ExerciseTargets = {
  /** Shared by all sets. Null for a bodyweight exercise. */
  weightKg: number | null
  /** One per set. Null shows the rep range, until the set has been done once. */
  reps: (number | null)[]
  /** Why, in a short sentence or two. */
  reason: string
}

/** What is carried from one time an exercise is done to the next. */
type Progress = ExerciseTargets & {
  /** Very low results in a row, not counting one that already made the weight lighter. */
  lowResults: number
  /** How many times the exercise was stepped back to each weight. */
  stepBacks: Record<number, number>
  /** Why the last result moved the weight, if it did. */
  weightReason: string | null
}

/** The targets on `day`, after every workout in `saved`. An exercise's history is the same in A and B. */
export function targetsFor(saved: SavedData, planned: PlannedExercise, day: Day): ExerciseTargets {
  const { exerciseId, setCount, repRange } = planned
  const exercise = getExercise(exerciseId)
  const first: Progress = {
    weightKg: exercise.startKg,
    reps: Array.from({ length: setCount }, () => null),
    reason: `First time: aim for ${repRange.min}-${repRange.max} reps on every set.`,
    lowResults: 0,
    stepBacks: {},
    weightReason: null,
  }
  let progress = first
  let lastDay: Day | null = null
  for (const workout of saved.workouts.toSorted((a, b) => a.startedAt - b.startedAt)) {
    const done = saved.sets.filter((set) => set.workoutId === workout.id && set.exerciseId === exerciseId)
    if (done.length === 0) continue
    // Eased as it was when shown, so meeting an eased target counts.
    if (lastDay) progress = easeOff(progress, daysBetween(lastDay, workout.day), repRange)
    progress = progressAfter(progress, done, exercise, planned)
    lastDay = workout.day
  }
  return lastDay ? easeOff(progress, daysBetween(lastDay, day), repRange) : progress
}

const shortBreakWeeks = 2
const longBreakWeeks = 6

/** Eases the targets after a break from the exercise of over 2 weeks. */
function easeOff(progress: Progress, daysSince: number, { min }: RepRange): Progress {
  if (daysSince <= shortBreakWeeks * 7) return progress

  const isLong = daysSince > longBreakWeeks * 7
  const { weightKg } = progress
  // About 10% lighter is one step at every weight the dumbbells have.
  const easedKg = isLong && weightKg !== null ? stepWeight(weightKg, -1) : weightKg
  const eased =
    easedKg === weightKg
      ? `reps start from ${min} again`
      : `${weightStepKg} kg comes off and reps start from ${min} again`
  const reason = `After a break of over ${isLong ? longBreakWeeks : shortBreakWeeks} weeks, ${eased}.`
  return {
    ...progress,
    weightKg: easedKg,
    reps: progress.reps.map(() => min),
    reason: progress.weightReason ? `${progress.weightReason} ${reason}` : reason,
    lowResults: 0,
  }
}

/** Upper-body dumbbell lifts this light go up by a large share of their weight, so they need extra reps first. */
const lightKg = 6
const extraReps = 5
const mostReps = 30

/** The reps every set must reach before the weight goes up: 5 more after each step back to it. */
function repsNeeded(
  { body }: Exercise,
  weightKg: number | null,
  { max }: RepRange,
  stepBacks: Progress['stepBacks'],
): number {
  if (weightKg === null) return max
  const extras = (body === 'upper' && weightKg <= lightKg ? 1 : 0) + (stepBacks[weightKg] ?? 0)
  return Math.min(mostReps, max + extras * extraReps)
}

/** The weight used for most sets, or the later one if tied. */
function weightUsed(done: SavedSet[]): number | null {
  const fromLastSet = done.toSorted((a, b) => b.number - a.number).map(({ weightKg }) => weightKg)
  const count = (weightKg: number | null) => fromLastSet.filter((other) => other === weightKg).length
  return fromLastSet.reduce((most, weightKg) => (count(weightKg) > count(most) ? weightKg : most))
}

function progressAfter(
  before: Progress,
  done: SavedSet[],
  exercise: Exercise,
  { setCount, repRange }: PlannedExercise,
): Progress {
  const { stepBacks } = before
  // What was logged wins: another weight becomes the exercise's weight.
  const weightKg = weightUsed(done)
  const changed = weightKg !== before.weightKg
  const atWeight = done.filter((set) => set.weightKg === weightKg)
  const needed = repsNeeded(exercise, weightKg, repRange, stepBacks)
  const allAtBottom = before.reps.map(() => repRange.min)

  const heavierKg = weightKg && stepWeight(weightKg, 1)
  if (heavierKg !== weightKg && atWeight.filter(({ reps }) => reps >= needed).length === setCount) {
    const reason = `Every set reached ${needed} last time, so ${weightStepKg} kg heavier.`
    return { weightKg: heavierKg, reps: allAtBottom, reason, lowResults: 0, stepBacks, weightReason: reason }
  }

  const isFirst = before.reps.every((target) => target === null)
  const lowSets = done.filter(({ reps }) => reps < repRange.min).length
  const isLow = lowSets > setCount / 2
  const isClearlyNotLow = done.length - lowSets >= setCount / 2
  // With too many sets skipped to tell, the count stays as it was.
  const lowResults = isLow ? before.lowResults + 1 : isClearlyNotLow ? 0 : before.lowResults
  const lighterKg = weightKg && stepWeight(weightKg, -1)
  const canGoLighter = lighterKg !== weightKg

  if (isLow && isFirst) {
    const step = canGoLighter ? `${weightStepKg} kg lighter` : `aim for ${repRange.min}`
    const reason = `Most sets were below ${repRange.min} last time, so ${step}.`
    return {
      weightKg: lighterKg,
      reps: allAtBottom,
      reason,
      lowResults: canGoLighter ? 0 : lowResults,
      stepBacks,
      weightReason: canGoLighter ? reason : null,
    }
  }

  const twiceLowReason = `Most sets were below ${repRange.min} two times in a row`
  if (isLow && lowResults >= 2 && lighterKg !== null && canGoLighter) {
    const steppedBack = { ...stepBacks, [lighterKg]: (stepBacks[lighterKg] ?? 0) + 1 }
    const reach = repsNeeded(exercise, lighterKg, repRange, steppedBack)
    const reason = `${twiceLowReason}, so ${weightStepKg} kg lighter. Reach ${reach} on every set to go heavier again.`
    return {
      weightKg: lighterKg,
      reps: before.reps.map(() => repRange.max),
      reason,
      lowResults: 0,
      stepBacks: steppedBack,
      weightReason: reason,
    }
  }

  if (isLow && lowResults >= 2 && !changed) {
    const easier = easierSwap(exercise.id)
    return {
      weightKg,
      reps: before.reps.map((target) => target && Math.min(needed, target)),
      reason: easier
        ? `${twiceLowReason}. An easier swap: ${easier.name}.`
        : `${twiceLowReason}. There is no lighter weight, so the targets stay.`,
      lowResults,
      stepBacks,
      weightReason: null,
    }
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
  const whyExtraReps =
    weightKg !== null && stepBacks[weightKg]
      ? `You stepped back to ${weightKg} kg, so`
      : 'Light weights need extra reps:'
  const reason = changed
    ? `You changed to ${weightKg} kg last time, so targets build from there.`
    : atWeight.length < done.length
      ? `Targets build from your ${weightKg} kg sets last time.`
      : reps.some((target) => target !== null && target > repRange.max)
        ? `${whyExtraReps} reach ${needed} on every set to add ${weightStepKg} kg.`
        : reasonFor(raised, reps.length, heavierKg !== weightKg, needed)
  return { weightKg, reps, reason, lowResults, stepBacks, weightReason: null }
}

function reasonFor(raised: number, setCount: number, canGoHeavier: boolean, needed: number): string {
  if (raised === setCount) return 'One more rep than last time.'
  if (raised > 0) return 'One more rep on some sets. The rest keep their target.'
  return canGoHeavier
    ? `Same targets as last time. Reach ${needed} on every set to add ${weightStepKg} kg.`
    : 'Same targets as last time.'
}
