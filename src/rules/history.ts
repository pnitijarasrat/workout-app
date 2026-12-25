import type { Day } from './day'
import { stepWeight, weightStepKg } from './dumbbell'
import { allExercises, type Exercise, getExercise } from './exercises'
import { type Change, type SavedData, type SavedSet, type SavedWorkout, sameSet, type SetKey, setsOf } from './log'
import { planFor } from './planChanges'
import { mostReps, weightUsed } from './progression'
import { type ReminderCount, reminderCounts } from './reminderCounts'
import { type BodyWeightToShow, bodyWeightToShow } from './weighIns'
import { stepReps, workoutToShow } from './workout'

export type PastExercise = {
  exercise: Exercise
  /** In the order of their numbers. Sets that were skipped are left out. */
  sets: SavedSet[]
  /**
   * False while the exercise is under way in the current workout, whose targets
   * must stay fixed until it ends.
   */
  canCorrect: boolean
}

export type PastWorkout = {
  id: string
  name: string
  day: Day
  /** Those with a set logged, in the order of the plan. */
  exercises: PastExercise[]
}

/** One workout's sets of an exercise, as a point on its line. */
export type ProgressPoint = {
  workoutId: string
  day: Day
  /** Milliseconds since 1970. */
  startedAt: number
  sets: SavedSet[]
  /** How high the point is. Only its order and distance to the others mean anything. */
  level: number
}

export type ExerciseProgress = {
  exercise: Exercise
  /** Oldest first, and never empty. */
  points: ProgressPoint[]
}

export type HistoryToShow = {
  /** Newest first. */
  workouts: PastWorkout[]
  /** Those done at least once. */
  exercises: ExerciseProgress[]
  bodyWeight: BodyWeightToShow
  reminders: ReminderCount[]
}

/** Everything done before now. A workout in progress is left out until it ends. */
export function historyToShow(saved: SavedData, now: Date, timeZone: string): HistoryToShow {
  const current = workoutToShow(saved, now, timeZone)
  const inProgressId = current.status === 'in progress' ? current.id : null
  const past = saved.workouts
    .filter(({ id }) => id !== inProgressId)
    .toSorted((a, b) => a.startedAt - b.startedAt)
  return {
    workouts: past.map((workout) => showPast(saved, workout, inProgressId)).reverse(),
    exercises: allExercises()
      .map((exercise) => ({ exercise, points: pointsOf(saved, past, exercise) }))
      .filter(({ points }) => points.length > 0),
    bodyWeight: bodyWeightToShow(saved, now, timeZone),
    reminders: reminderCounts(saved, now, timeZone),
  }
}

/** `past` is oldest first. */
const pointsOf = (saved: SavedData, past: SavedWorkout[], exercise: Exercise): ProgressPoint[] =>
  past
    .map(({ id, day, startedAt }) => ({ workoutId: id, day, startedAt, sets: setsOf(saved, id, exercise.id) }))
    .filter(({ sets }) => sets.length > 0)
    .map((point) => ({ ...point, level: levelOf(point.sets) }))

/**
 * Average reps at the weight used. With a weight, reps fill the gap to the next
 * weight, so that going heavier always counts as higher though reps start again.
 */
function levelOf(sets: SavedSet[]): number {
  const weightKg = weightUsed(sets)
  const atWeight = sets.filter((set) => set.weightKg === weightKg)
  const reps = atWeight.reduce((sum, set) => sum + set.reps, 0) / atWeight.length
  return weightKg === null ? reps : weightKg + weightStepKg * Math.min(1, reps / mostReps)
}

function showPast(saved: SavedData, { id, key, day }: SavedWorkout, inProgressId: string | null): PastWorkout {
  const exercises = planFor(saved, key, id)
    .flat()
    .map(({ exerciseId }) => ({
      exercise: getExercise(exerciseId),
      sets: setsOf(saved, id, exerciseId),
      canCorrect: !saved.sets.some((set) => set.workoutId === inProgressId && set.exerciseId === exerciseId),
    }))
    .filter(({ sets }) => sets.length > 0)
  return { id, name: `Workout ${key}`, day, exercises }
}

/** What the user can correct in a logged set. */
export type Correction = Pick<SavedSet, 'weightKg' | 'reps'>
export type SetPart = 'weight' | 'reps'

/** Moves the weight or reps of a correction one step. */
export function changeCorrection({ weightKg, reps }: Correction, part: SetPart, step: 1 | -1): Correction {
  return part === 'weight'
    ? { weightKg: weightKg && stepWeight(weightKg, step), reps }
    : { weightKg, reps: stepReps(reps, step) }
}

/** Corrects a logged set. Later targets follow by themselves, as they are always worked out from the sets. */
export function correctSet(saved: SavedData, key: SetKey, { weightKg, reps }: Correction): Change {
  const set = saved.sets.find((other) => sameSet(other, key))
  return set ? { putSet: { ...set, weightKg, reps } } : {}
}
