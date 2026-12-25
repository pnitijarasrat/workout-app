import { type Exercise, getExercise } from './exercises'
import { type PlannedExercise, type RepRange, warmUp, workoutA } from './plan'

export { allExercises, swapAlternatives } from './exercises'
export type { Exercise, RepRange }

export type SetToShow = {
  /** Null for a bodyweight exercise. */
  weightKg: number | null
  repRange: RepRange
}

export type ExerciseToShow = { exercise: Exercise; sets: SetToShow[] }

export type WorkoutToShow = {
  name: string
  warmUp: string
  supersets: ExerciseToShow[][]
}

export function workoutToShow(): WorkoutToShow {
  return {
    name: 'Workout A',
    warmUp,
    supersets: workoutA.map((superset) => superset.map(showExercise)),
  }
}

function showExercise({ exerciseId, sets, repRange }: PlannedExercise): ExerciseToShow {
  const exercise = getExercise(exerciseId)
  return {
    exercise,
    sets: Array.from({ length: sets }, () => ({ weightKg: exercise.startKg, repRange })),
  }
}
