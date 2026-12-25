import type { ExerciseId } from './exercises'

/** The lowest and highest reps aimed for in an exercise's sets. */
export type RepRange = { min: number; max: number }

export type WorkoutKey = 'A' | 'B'

/** A fixed position in the plan, named after the exercise the app ships there. */
export type Place = { workoutKey: WorkoutKey; originalId: ExerciseId }

export type PlannedExercise = {
  place: Place
  exerciseId: ExerciseId
  setCount: number
  repRange: RepRange
}

export type Superset = [PlannedExercise, PlannedExercise]

const plannedIn =
  (workoutKey: WorkoutKey) =>
  (exerciseId: ExerciseId, min: number, max: number): PlannedExercise => ({
    place: { workoutKey, originalId: exerciseId },
    exerciseId,
    setCount: 3,
    repRange: { min, max },
  })

const inA = plannedIn('A')
const inB = plannedIn('B')

/** The two workouts as shipped, which alternate. */
export const plan: Record<WorkoutKey, Superset[]> = {
  A: [
    [inA('goblet-squat', 10, 20), inA('lateral-raise', 12, 25)],
    [inA('floor-press', 8, 15), inA('one-arm-row', 8, 15)],
    [inA('romanian-deadlift', 8, 15), inA('curl', 10, 20)],
  ],
  B: [
    [inB('split-squat', 8, 15), inB('overhead-press', 8, 16)],
    [inB('two-arm-bent-over-row', 8, 15), inB('push-up', 8, 25)],
    [inB('romanian-deadlift', 8, 15), inB('one-leg-calf-raise', 12, 25)],
  ],
}

export const description = 'Full body, about 45 min'

export const warmUp =
  'one or two easy sets before the squat, and one before the first press, row and deadlift.'

export const effortCue = 'Stop when you could do only one or two more good reps.'
