import type { ExerciseId } from './exercises'

/** The lowest and highest reps aimed for in an exercise's sets. */
export type RepRange = { min: number; max: number }

export type PlannedExercise = {
  exerciseId: ExerciseId
  sets: number
  repRange: RepRange
}

export type Superset = [PlannedExercise, PlannedExercise]

const planned = (exerciseId: ExerciseId, min: number, max: number): PlannedExercise => ({
  exerciseId,
  sets: 3,
  repRange: { min, max },
})

export const workoutA: Superset[] = [
  [planned('goblet-squat', 10, 20), planned('lateral-raise', 12, 25)],
  [planned('floor-press', 8, 15), planned('one-arm-row', 8, 15)],
  [planned('romanian-deadlift', 8, 15), planned('curl', 10, 20)],
]

export const warmUp =
  'one or two easy sets before the squat, and one before the first press, row and deadlift.'
