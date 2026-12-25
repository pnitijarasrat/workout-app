import { type Day, dayOf } from './day'
import type { ExerciseId } from './exercises'
import { plan, type RepRange, type WorkoutKey } from './plan'
import type { WorkoutToShow } from './workout'

/** The weight and reps proposed for a set before it is performed. */
export type Target = {
  /** Null for a bodyweight exercise. */
  weightKg: number | null
  repRange: RepRange
}

export type SavedWorkout = {
  id: string
  key: WorkoutKey
  day: Day
  /** Moments are milliseconds since 1970. */
  startedAt: number
  /** Null while in progress, and for good if the day ended first. */
  endedAt: number | null
}

export type SavedSet = {
  workoutId: string
  exerciseId: ExerciseId
  /** 1 for the exercise's first set. */
  number: number
  /** Null for a bodyweight exercise. */
  weightKg: number | null
  reps: number
  /** The target shown when the set was ticked. */
  target: Target
}

/** Everything the phone stores. */
export type SavedData = { workouts: SavedWorkout[]; sets: SavedSet[] }

export const noData: SavedData = { workouts: [], sets: [] }

/** What one action saves. All of it is saved, or none. */
export type Change = {
  putWorkout?: SavedWorkout
  putSet?: SavedSet
  deleteWorkout?: SavedWorkout
  deleteSet?: SavedSet
}

const sameSet = (a: SavedSet, b: SavedSet) =>
  a.workoutId === b.workoutId && a.exerciseId === b.exerciseId && a.number === b.number

export function applyChange(saved: SavedData, change: Change): SavedData {
  const { putWorkout, putSet, deleteWorkout, deleteSet } = change
  const workouts = saved.workouts.filter(
    ({ id }) => id !== putWorkout?.id && id !== deleteWorkout?.id,
  )
  const sets = saved.sets.filter(
    (set) => !(putSet && sameSet(set, putSet)) && !(deleteSet && sameSet(set, deleteSet)),
  )
  if (putWorkout) workouts.push(putWorkout)
  if (putSet) sets.push(putSet)
  return { workouts, sets }
}

export function lastWorkout({ workouts }: SavedData): SavedWorkout | undefined {
  return workouts.reduce<SavedWorkout | undefined>(
    (last, workout) => (last && last.startedAt > workout.startedAt ? last : workout),
    undefined,
  )
}

/** The id of the last workout other than the given one. */
export function workoutBefore({ workouts, sets }: SavedData, id: string | null): string | null {
  return lastWorkout({ workouts: workouts.filter((workout) => workout.id !== id), sets })?.id ?? null
}

/**
 * The saved workout a screen is showing, if it has started. A and B alternate, so
 * the screen's workout is the last one saved exactly when both are A or both are B.
 */
function startedWorkout(saved: SavedData, shown: WorkoutToShow): SavedWorkout | undefined {
  const last = lastWorkout(saved)
  return last?.key === shown.key ? last : undefined
}

/** Ticks a set as shown, starting the workout if this is its first. */
export function logSet(
  saved: SavedData,
  shown: WorkoutToShow,
  exerciseId: ExerciseId,
  number: number,
  now: Date,
  timeZone: string,
): Change {
  const set = shown.supersets
    .flat()
    .find(({ exercise }) => exercise.id === exerciseId)
    ?.sets.find((candidate) => candidate.number === number)
  if (!set) throw new Error(`Workout ${shown.key} has no set ${number} of ${exerciseId}`)

  const workout = startedWorkout(saved, shown) ?? {
    id: now.toISOString(),
    key: shown.key,
    day: dayOf(now, timeZone),
    startedAt: now.getTime(),
    endedAt: null,
  }
  const { weightKg, reps, target } = set
  const putSet: SavedSet = { workoutId: workout.id, exerciseId, number, weightKg, reps, target }
  const complete = everySetLogged(applyChange(saved, { putSet }), workout)
  return { putWorkout: { ...workout, endedAt: complete ? now.getTime() : null }, putSet }
}

/** Unticks a set, which reopens an ended workout. With no sets left, the workout never started. */
export function unlogSet(
  saved: SavedData,
  shown: WorkoutToShow,
  exerciseId: ExerciseId,
  number: number,
): Change {
  const workout = startedWorkout(saved, shown)
  const sets = saved.sets.filter(({ workoutId }) => workoutId === workout?.id)
  const deleteSet = sets.find((set) => set.exerciseId === exerciseId && set.number === number)
  if (!workout || !deleteSet) return {}
  return sets.length === 1
    ? { deleteSet, deleteWorkout: workout }
    : { deleteSet, putWorkout: { ...workout, endedAt: null } }
}

export function finishWorkout(saved: SavedData, shown: WorkoutToShow, now: Date): Change {
  const workout = startedWorkout(saved, shown)
  return workout ? { putWorkout: { ...workout, endedAt: now.getTime() } } : {}
}

function everySetLogged({ sets }: SavedData, workout: SavedWorkout): boolean {
  return plan[workout.key].flat().every(({ exerciseId, setCount }) =>
    Array.from({ length: setCount }, (_, index) => index + 1).every((number) =>
      sets.some(
        (set) =>
          set.workoutId === workout.id && set.exerciseId === exerciseId && set.number === number,
      ),
    ),
  )
}
