import type { ExerciseId } from './exercises'
import type { Change, SavedData, SetKey } from './log'
import type { Settings } from './settings'
import { nextExercise, type WorkoutToShow } from './workout'

/** The rest since the last tick. It is kept once it ends, until the next tick or a dismissal. */
export type SavedRest = {
  /** The set that started it. */
  after: SetKey
  /** Milliseconds since 1970, so the time left is right however long the app was away. */
  endsAt: number
}

export type RestToShow =
  | { status: 'resting'; secondsLeft: number }
  | { status: 'done'; next: { id: ExerciseId; name: string; set: number } }

const extraSeconds = 30

/** The full rest a ticked set starts. */
export function restAfter(
  { workoutId, exerciseId, number }: SetKey,
  { restSeconds }: Settings,
  now: Date,
): SavedRest {
  return { after: { workoutId, exerciseId, number }, endsAt: now.getTime() + restSeconds * 1000 }
}

/** The rest for now, or null if there is none. It never outlives its workout. */
export function restToShow({ rest }: SavedData, workout: WorkoutToShow, now: Date): RestToShow | null {
  if (!rest || rest.after.workoutId !== workout.id || workout.status !== 'in progress') return null
  const secondsLeft = Math.ceil((rest.endsAt - now.getTime()) / 1000)
  if (secondsLeft > 0) return { status: 'resting', secondsLeft }

  const nextId = nextExercise(workout, rest.after.exerciseId)
  const next = workout.supersets.flat().find(({ exercise }) => exercise.id === nextId)
  const set = next?.sets.find(({ logged }) => !logged)
  if (!next || !set) return null
  return { status: 'done', next: { id: next.exercise.id, name: next.exercise.name, set: set.number } }
}

/** Lengthens the current rest, unless it has just ended. */
export function addRest({ rest }: SavedData, now: Date): Change {
  if (!rest || rest.endsAt <= now.getTime()) return {}
  return { rest: { ...rest, endsAt: rest.endsAt + extraSeconds * 1000 } }
}

/** Skips the current rest, or dismisses one that is done. */
export const endRest = (): Change => ({ rest: null })
