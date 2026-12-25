import { type Exercise, type ExerciseId, getExercise } from './exercises'
import { description, effortCue, type PlannedExercise, type RepRange, warmUp, workoutA } from './plan'

export { allExercises, swapAlternatives } from './exercises'
export type { Exercise, ExerciseId, RepRange }

export type SetToShow = {
  /** Null for a bodyweight exercise. */
  weightKg: number | null
  repRange: RepRange
}

export type ExerciseToShow = { exercise: Exercise; sets: SetToShow[] }

export type WorkoutToShow = {
  name: string
  description: string
  warmUp: string
  effortCue: string
  supersets: ExerciseToShow[][]
}

export function workoutToShow(): WorkoutToShow {
  return {
    name: 'Workout A',
    description,
    warmUp,
    effortCue,
    supersets: workoutA.map((superset) => superset.map(showExercise)),
  }
}

function showExercise({ exerciseId, setCount, repRange }: PlannedExercise): ExerciseToShow {
  const exercise = getExercise(exerciseId)
  return {
    exercise,
    sets: Array.from({ length: setCount }, () => ({ weightKg: exercise.startKg, repRange })),
  }
}
