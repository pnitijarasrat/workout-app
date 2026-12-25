import type { Exercise, ExerciseId } from './exercises'
import type { Change } from './log'
import type { ExerciseToShow, WorkoutToShow } from './workout'

/** Times in a row without any rep target going up that make a stall. */
export const stallTimes = 3

/** What the user chose when an exercise stopped progressing or outgrew the dumbbells. */
export type SavedAnswer = {
  prompt: Prompt['kind']
  exerciseId: ExerciseId
  /**
   * The last workout that included the exercise when it was asked. The answer
   * takes effect right after that workout, whatever the clock says.
   */
  afterWorkoutId: string
  answer: Answer
}

export type Answer = 'keep going' | 'lighter' | 'swap'

/** A choice for the user. Nothing changes until it is answered. */
export type Prompt = { afterWorkoutId: string } & (
  | {
      kind: 'stall'
      /** One step lighter, or null if there is no lighter weight. */
      lighterKg: number | null
    }
  /** Asked once, when every set reaches the most reps with no heavier weight. */
  | { kind: 'harder swap'; swap: Exercise }
)

export const sameAnswer = (a: SavedAnswer, b: SavedAnswer) =>
  a.prompt === b.prompt && a.exerciseId === b.exerciseId && a.afterWorkoutId === b.afterWorkoutId

/** Answers the question an exercise shows, if it shows one. A swap is answered by swapping. */
export function answerPrompt({ exercise, prompt }: Pick<ExerciseToShow, 'exercise' | 'prompt'>, answer: Answer): Change {
  if (!prompt) return {}
  const { kind, afterWorkoutId } = prompt
  return { putAnswers: [{ prompt: kind, exerciseId: exercise.id, afterWorkoutId, answer }] }
}

/** Answers the combined note: keep going with every exercise in it. */
export function keepAllGoing({ stalledTogether }: Pick<WorkoutToShow, 'stalledTogether'>): Change {
  return { putAnswers: stalledTogether.flatMap((stall) => answerPrompt(stall, 'keep going').putAnswers ?? []) }
}
