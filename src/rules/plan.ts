import type { ExerciseId } from './exercises'

/** The lowest and highest reps aimed for in an exercise's sets. */
export type RepRange = { min: number; max: number }

export type PlannedExercise = {
  exerciseId: ExerciseId
  setCount: number
  repRange: RepRange
}

export type Superset = [PlannedExercise, PlannedExercise]

const planned = (exerciseId: ExerciseId, min: number, max: number): PlannedExercise => ({
  exerciseId,
  setCount: 3,
  repRange: { min, max },
})

export type WorkoutKey = 'A' | 'B'

/** The two workouts, which alternate. */
export const plan: Record<WorkoutKey, Superset[]> = {
  A: [
    [planned('goblet-squat', 10, 20), planned('lateral-raise', 12, 25)],
    [planned('floor-press', 8, 15), planned('one-arm-row', 8, 15)],
    [planned('romanian-deadlift', 8, 15), planned('curl', 10, 20)],
  ],
  B: [
    [planned('split-squat', 8, 15), planned('overhead-press', 8, 16)],
    [planned('two-arm-bent-over-row', 8, 15), planned('push-up', 8, 25)],
    [planned('romanian-deadlift', 8, 15), planned('one-leg-calf-raise', 12, 25)],
  ],
}

export const description = 'Full body, about 45 min'

export const warmUp =
  'one or two easy sets before the squat, and one before the first press, row and deadlift.'

export const effortCue = 'Stop when you could do only one or two more good reps.'
