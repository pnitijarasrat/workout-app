import { type Day, daysBetween } from './day'
import { roundDownWeight, stepWeight, weightStepKg } from './dumbbell'
import { easierSwap, type Exercise, getExercise } from './exercises'
import type { SavedData, SavedSet } from './log'
import type { PlannedExercise, RepRange } from './plan'
import { exercisesFor, heldBefore, sameRange } from './planChanges'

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
  return progressFor(saved, planned, day) ?? firstTime(planned, startKg(saved, planned, day))
}

const firstTime = ({ setCount, repRange }: PlannedExercise, weightKg: number | null): Progress => ({
  weightKg,
  reps: Array.from({ length: setCount }, () => null),
  reason: `First time: aim for ${repRange.min}-${repRange.max} reps on every set.`,
  lowResults: 0,
  stepBacks: {},
  weightReason: null,
})

/** The listed starting weight, or half that of the exercise last done in the same place if that is heavier. */
function startKg(saved: SavedData, planned: PlannedExercise, day: Day): number | null {
  const listedKg = getExercise(planned.exerciseId).startKg
  if (listedKg === null) return null

  for (const exerciseId of heldBefore(saved, planned)) {
    const replaced = progressFor(saved, { ...planned, exerciseId }, day)
    if (replaced) return Math.max(listedKg, roundDownWeight((replaced.weightKg ?? 0) / 2))
  }
  return listedKg
}

/** Null for an exercise never done. */
function progressFor(saved: SavedData, planned: PlannedExercise, day: Day): Progress | null {
  const { exerciseId } = planned
  const exercise = getExercise(exerciseId)
  let progress: Progress | null = null
  let last: { day: Day; repRange: RepRange } | null = null
  for (const workout of saved.workouts.toSorted((a, b) => a.startedAt - b.startedAt)) {
    const done = saved.sets
      .filter((set) => set.workoutId === workout.id && set.exerciseId === exerciseId)
      .toSorted((a, b) => a.number - b.number)
    if (done.length === 0) continue
    // The sets and rep range it had then, which the plan may have changed since.
    const { setCount, target } = done[0]!
    const plannedThen = { ...planned, setCount, repRange: target.repRange }
    // The weight it started at was shown on the first set done.
    progress ??= firstTime(plannedThen, target.weightKg)
    // Eased as it was when shown, so meeting an eased target counts.
    if (last) {
      // Sets that only the other workout has keep their targets, as if skipped.
      const isOther = workout.key !== planned.place.workoutKey
      const kept = isOther ? Math.max(setCount, progress.reps.length) : setCount
      progress = carryOver(progress, last, exercise, { ...plannedThen, setCount: kept }, workout.day)
    }
    const { weightKg, reps }: Progress = progress
    progress = progressAfter({ ...progress, reps: reps.slice(0, setCount) }, done, exercise, plannedThen)
    if (progress.weightKg === weightKg) progress = { ...progress, reps: [...progress.reps, ...reps.slice(setCount)] }
    last = { day: workout.day, repRange: target.repRange }
  }
  return progress && last && carryOver(progress, last, exercise, planned, day)
}

/** The targets for `day`, given the sets and rep range planned for it and when the exercise was last done. */
function carryOver(
  progress: Progress,
  last: { day: Day; repRange: RepRange },
  exercise: Exercise,
  planned: PlannedExercise,
  day: Day,
): Progress {
  const fitted = fitTo(progress, last.repRange, exercise, planned)
  return easeOff(fitted, daysBetween(last.day, day), planned.repRange)
}

/** Fits targets to the planned sets and rep range, if these are not what they were. The weight stays. */
function fitTo(
  progress: Progress,
  lastRange: RepRange,
  exercise: Exercise,
  { setCount, repRange }: PlannedExercise,
): Progress {
  const { weightKg, stepBacks, weightReason } = progress
  const lastTarget = progress.reps.at(-1) ?? null
  const reps = Array.from({ length: setCount }, (_, index) =>
    index < progress.reps.length ? progress.reps[index]! : lastTarget,
  )
  if (sameRange(lastRange, repRange)) return { ...progress, reps }

  const needed = repsNeeded(exercise, weightKg, repRange, stepBacks)
  const canGoHeavier = weightKg !== null && stepWeight(weightKg, 1) !== weightKg
  const fits = `Targets now fit ${repRange.min}-${repRange.max} reps.`
  return {
    ...progress,
    reps: reps.map((target) => target && Math.min(needed, Math.max(repRange.min, target))),
    reason: weightReason
      ? `${weightReason} ${fits}`
      : canGoHeavier
        ? `${fits} Reach ${needed} on every set to add ${weightStepKg} kg.`
        : fits,
  }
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
  { place, setCount, repRange }: PlannedExercise,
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
    const weightReason = `${twiceLowReason}, so ${weightStepKg} kg lighter.`
    return {
      weightKg: lighterKg,
      reps: before.reps.map(() => repRange.max),
      reason: `${weightReason} Reach ${reach} on every set to go heavier again.`,
      lowResults: 0,
      stepBacks: steppedBack,
      weightReason,
    }
  }

  if (isLow && lowResults >= 2 && !changed) {
    const easier = easierSwap(exercise.id, exercisesFor(place))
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
