import { type Day, daysBetween } from './day'
import { roundDownWeight, stepWeight, weightStepKg } from './dumbbell'
import { easierSwap, type Exercise, type ExerciseId, getExercise, harderSwap } from './exercises'
import type { SavedData, SavedSet } from './log'
import type { PlannedExercise, RepRange } from './plan'
import { type Prompt, type SavedAnswer, stallTimes } from './prompts'
import { exercisesFor, heldBefore, sameRange } from './planChanges'

/** An exercise's targets for one workout, worked out from the workouts before it. */
export type ExerciseTargets = {
  /** Shared by all sets. Null for a bodyweight exercise. */
  weightKg: number | null
  /** One per set. Null shows the rep range, until the set has been done once. */
  reps: (number | null)[]
  /** Why, in a short sentence or two. */
  reason: string
  /** A choice to offer the user, or null if there is none. */
  prompt: Prompt | null
}

/** What is carried from one time an exercise is done to the next. */
type Progress = Omit<ExerciseTargets, 'prompt'> & {
  /** Very low results in a row, not counting one that already made the weight lighter. */
  lowResults: number
  /** How many times the exercise was stepped back to each weight. */
  stepBacks: Record<number, number>
  /** Why the last result moved the weight, if it did. */
  weightReason: string | null
  /** Times in a row that no rep target went up. */
  timesUnchanged: number
  /** Whether every set has reached the most reps with no heavier weight to go to. */
  toppedOut: boolean
}

/** One result's effect on the targets themselves. */
type Result = Omit<Progress, 'timesUnchanged' | 'toppedOut'>

/** The targets on `day`, after every workout in `saved`. An exercise's history is the same in A and B. */
export function targetsFor(saved: SavedData, planned: PlannedExercise, day: Day): ExerciseTargets {
  const progress = progressFor(saved, planned, day)
  if (!progress) return { ...firstTime(planned, startKg(saved, planned, day)), prompt: null }
  return { ...progress, prompt: promptFor(progress, saved.answers, planned) }
}

const firstTime = ({ setCount, repRange }: PlannedExercise, weightKg: number | null): Progress => ({
  weightKg,
  reps: Array.from({ length: setCount }, () => null),
  reason: `First time: aim for ${repRange.min}-${repRange.max} reps on every set.`,
  lowResults: 0,
  stepBacks: {},
  weightReason: null,
  timesUnchanged: 0,
  toppedOut: false,
})

function promptFor(
  { weightKg, reps, timesUnchanged, toppedOut, lastWorkoutId }: ProgressSoFar,
  answers: SavedAnswer[],
  { exerciseId, place }: PlannedExercise,
): Prompt | null {
  const wasAsked = answers.some((saved) => saved.prompt === 'harder swap' && saved.exerciseId === exerciseId)
  const swap = wasAsked ? undefined : harderSwap(exerciseId, exercisesFor(place))
  if (toppedOut) return swap ? { kind: 'harder swap', swap, afterWorkoutId: lastWorkoutId } : null
  // With nowhere left to go, staying at the most reps is no stall.
  const isAtMost = isHeaviest(weightKg) && reps.every((target) => target === mostReps)
  if (timesUnchanged < stallTimes || (isAtMost && !swap)) return null
  return { kind: 'stall', lighterKg: lighterThan(weightKg), afterWorkoutId: lastWorkoutId }
}

/** One step lighter, or null if there is no lighter weight. */
function lighterThan(weightKg: number | null): number | null {
  const lighterKg = weightKg && stepWeight(weightKg, -1)
  return lighterKg === weightKg ? null : lighterKg
}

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

type ProgressSoFar = Progress & { lastWorkoutId: string }

/** Null for an exercise never done. */
function progressFor(saved: SavedData, planned: PlannedExercise, day: Day): ProgressSoFar | null {
  const { exerciseId } = planned
  const exercise = getExercise(exerciseId)
  let progress: Progress | null = null
  let last: LastTime | null = null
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
    const before: Progress = { ...progress, reps: reps.slice(0, setCount) }
    const result = progressAfter(before, done, exercise, plannedThen)
    progress = { ...result, timesUnchanged: countUnchanged(before, result, done, setCount), toppedOut: false }
    if (progress.weightKg === weightKg) progress = { ...progress, reps: [...progress.reps, ...reps.slice(setCount)] }
    progress = { ...progress, toppedOut: isToppedOut(before, progress, done, setCount) }
    progress = applyAnswer(progress, saved.answers, exerciseId, workout.id)
    last = { workoutId: workout.id, day: workout.day, repRange: target.repRange }
  }
  if (!progress || !last) return null
  return { ...carryOver(progress, last, exercise, planned, day), lastWorkoutId: last.workoutId }
}

/** When an exercise was last done, and the rep range it had then. */
type LastTime = { workoutId: string; day: Day; repRange: RepRange }

function countUnchanged(before: Progress, after: Result, done: SavedSet[], setCount: number): number {
  const weightChanged = weightUsed(done) !== before.weightKg || after.weightKg !== before.weightKg
  const wentUp = after.reps.some((target, index) => target !== null && target > (before.reps[index] ?? 0))
  if (weightChanged || wentUp) return 0
  return before.timesUnchanged + (done.length === setCount ? 1 : 0)
}

/** `after` includes the targets of sets that only the other workout has. */
function isToppedOut(before: Progress, after: Result, done: SavedSet[], setCount: number): boolean {
  const { weightKg, reps } = after
  if (!isHeaviest(weightKg)) return false
  const reached = done.filter((set) => set.weightKg === weightKg && set.reps >= mostReps).length === setCount
  return (reached && reps.every((target) => target === mostReps)) || (before.toppedOut && before.weightKg === weightKg)
}

/** Follows the user's answer to a stall. If a corrected log no longer has the stall, nothing is left to answer. */
function applyAnswer(progress: Progress, answers: SavedAnswer[], id: ExerciseId, workoutId: string): Progress {
  const saved = answers.find(
    ({ prompt, exerciseId, afterWorkoutId }) =>
      prompt === 'stall' && exerciseId === id && afterWorkoutId === workoutId,
  )
  if (!saved || progress.toppedOut || progress.timesUnchanged < stallTimes) return progress

  const restarted = { ...progress, timesUnchanged: 0 }
  const lighterKg = lighterThan(progress.weightKg)
  if (saved.answer !== 'lighter' || lighterKg === null) return restarted
  return {
    ...restarted,
    weightKg: lighterKg,
    reason: `You chose to go ${weightStepKg} kg lighter, with the same reps.`,
    lowResults: 0,
    weightReason: `You chose to go ${weightStepKg} kg lighter.`,
  }
}

/** The targets for `day`, given the sets and rep range planned for it and when the exercise was last done. */
function carryOver(
  progress: Progress,
  last: LastTime,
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
  const fits = `Targets now fit ${repRange.min}-${repRange.max} reps.`
  return {
    ...progress,
    reps: reps.map((target) => target && Math.min(needed, Math.max(repRange.min, target))),
    reason: weightReason
      ? `${weightReason} ${fits}`
      : isHeaviest(weightKg)
        ? buildReason
        : `${fits} Reach ${needed} on every set to add ${weightStepKg} kg.`,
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
    timesUnchanged: 0,
    toppedOut: false,
  }
}

/** Upper-body dumbbell lifts this light go up by a large share of their weight, so they need extra reps first. */
const lightKg = 6
const extraReps = 5

const isLight = (body: Exercise['body'], weightKg: number) => body === 'upper' && weightKg <= lightKg

/** The most reps any target asks for. */
export const mostReps = 30

/** Whether there is no weight to add: at the heaviest the dumbbells go, or on bodyweight. */
const isHeaviest = (weightKg: number | null) => weightKg === null || stepWeight(weightKg, 1) === weightKg

const buildReason = `With no heavier weight, reps build to ${mostReps}.`

/**
 * The reps every set must reach before the weight goes up: 5 more after each step
 * back to it. With no heavier weight, the most reps there are to build to.
 */
function repsNeeded(
  { body }: Exercise,
  weightKg: number | null,
  { max }: RepRange,
  stepBacks: Progress['stepBacks'],
): number {
  if (weightKg === null || isHeaviest(weightKg)) return mostReps
  const extras = (isLight(body, weightKg) ? 1 : 0) + (stepBacks[weightKg] ?? 0)
  return Math.min(mostReps, max + extras * extraReps)
}

/** The weight used for most sets, or the later one if tied. */
export function weightUsed(done: SavedSet[]): number | null {
  const fromLastSet = done.toSorted((a, b) => b.number - a.number).map(({ weightKg }) => weightKg)
  const count = (weightKg: number | null) => fromLastSet.filter((other) => other === weightKg).length
  return fromLastSet.reduce((most, weightKg) => (count(weightKg) > count(most) ? weightKg : most))
}

function progressAfter(
  before: Progress,
  done: SavedSet[],
  exercise: Exercise,
  { place, setCount, repRange }: PlannedExercise,
): Result {
  const { stepBacks } = before
  // What was logged wins: another weight becomes the exercise's weight.
  const weightKg = weightUsed(done)
  const changed = weightKg !== before.weightKg
  const atWeight = done.filter((set) => set.weightKg === weightKg)
  // Going lighter from the heaviest weight can leave targets above what the lighter one needs.
  const needed = Math.max(
    repsNeeded(exercise, weightKg, repRange, stepBacks),
    ...(changed ? [] : before.reps.map((target) => target ?? 0)),
  )
  const allAtBottom = before.reps.map(() => repRange.min)

  const allReached = atWeight.filter(({ reps }) => reps >= needed).length === setCount
  if (weightKg !== null && !isHeaviest(weightKg) && allReached) {
    const reason = `Every set reached ${needed} last time, so ${weightStepKg} kg heavier.`
    return { weightKg: stepWeight(weightKg, 1), reps: allAtBottom, reason, lowResults: 0, stepBacks, weightReason: reason }
  }

  const isFirst = before.reps.every((target) => target === null)
  const lowSets = done.filter(({ reps }) => reps < repRange.min).length
  const isLow = lowSets > setCount / 2
  const isClearlyNotLow = done.length - lowSets >= setCount / 2
  // With too many sets skipped to tell, the count stays as it was.
  const lowResults = isLow ? before.lowResults + 1 : isClearlyNotLow ? 0 : before.lowResults
  const lighterKg = lighterThan(weightKg)
  const canGoLighter = lighterKg !== null

  if (isLow && isFirst) {
    const step = canGoLighter ? `${weightStepKg} kg lighter` : `aim for ${repRange.min}`
    const reason = `Most sets were below ${repRange.min} last time, so ${step}.`
    return {
      weightKg: lighterKg ?? weightKg,
      reps: allAtBottom,
      reason,
      lowResults: canGoLighter ? 0 : lowResults,
      stepBacks,
      weightReason: canGoLighter ? reason : null,
    }
  }

  const twiceLowReason = `Most sets were below ${repRange.min} two times in a row`
  if (isLow && lowResults >= 2 && canGoLighter) {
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
  const isPastTop = reps.some((target) => target !== null && target > repRange.max)
  const reason = () => {
    if (allReached) return `Every set reached ${needed}, so the target stays there.`
    if (changed) return `You changed to ${weightKg} kg last time, so targets build from there.`
    if (atWeight.length < done.length) return `Targets build from your ${weightKg} kg sets last time.`
    if (isPastTop) return pastTopReason(exercise, weightKg, stepBacks, needed)
    return reasonFor(raised, reps.length, !isHeaviest(weightKg), needed)
  }
  return { weightKg, reps, reason: reason(), lowResults, stepBacks, weightReason: null }
}

/** Why targets go above the rep range. */
function pastTopReason(
  { body }: Exercise,
  weightKg: number | null,
  stepBacks: Progress['stepBacks'],
  needed: number,
): string {
  if (weightKg === null || isHeaviest(weightKg)) return buildReason
  const reach = `each ${needed} on every set to add ${weightStepKg} kg.`
  if (stepBacks[weightKg]) return `You stepped back to ${weightKg} kg, so r${reach}`
  if (isLight(body, weightKg)) return `Light weights need extra reps: r${reach}`
  return `R${reach}`
}

function reasonFor(raised: number, setCount: number, canGoHeavier: boolean, needed: number): string {
  if (raised === setCount) return 'One more rep than last time.'
  if (raised > 0) return 'One more rep on some sets. The rest keep their target.'
  return canGoHeavier
    ? `Same targets as last time. Reach ${needed} on every set to add ${weightStepKg} kg.`
    : 'Same targets as last time.'
}
